import { Tutored, type AskTurn, type CardData, type CheckResult, type PromptKind } from '../contract';
import { explainsItself, LEARNING_INFO, NATIVE_INFO, isIn } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { frameParts, isFrame } from './frame';
import { kindOf } from './kinds';
import { DATA_RULE, tag, voiceOf } from './prompts';
import { letters } from './term';
import { wrongLanguage } from './validate';
import { revealsTerm, tokens } from './words';

/** Where the learner is on the card. `answer` and `result` are there once the card is answered. */
export interface Moment { situation: number; hidden: boolean; over: boolean; answer: string; result: CheckResult | null }

const plain = (text: string) => text.replaceAll('*', '');

const EXERCISE: Record<PromptKind, string> = {
  moment: 'they read a situation and say a sentence in it', tell: 'they are asked to tell about something from their own life',
  write: 'they are asked to write a line of a text', translate: 'they translate the sentence in <situation>',
};
export const tutorSystem = (card: CardData, { hidden, over }: Pick<Moment, 'hidden' | 'over'>, kind: PromptKind = 'moment') => {
  const target = LEARNING_INFO[card.learning].name;
  const itself = explainsItself(card);
  const what = isFrame(card.term) ? 'sentence structure' : 'word';
  return `You are a warm, honest ${target} teacher. A ${card.level} learner is reviewing a vocabulary card: ${EXERCISE[kind]} with the card's ${what}. Beside the card they can ask you anything about it.
${DATA_RULE} The learner's question is in <question>: answer it, as long as it is about this card or about ${target}. For anything else, say in one friendly line that you are here for the card.
Rules:
- reply: answer the question first, then the reason if it helps. 1 to 4 short sentences, more only when they ask for more. Plain text: no headings, no asterisks, no lists. Start a new line for a new thought.
- Say what native speakers really do. When the ${what} is unusual, too formal or old-fashioned in this situation, say so plainly and name what people would say there instead, and where the ${what} does belong. The card and its feedback were written by an AI and can be wrong: when they are, say it. Never defend them, and never agree with the learner only to be nice.
- When you are not sure, say so.
- examples: 0 to 3 sentences in ${target} that show the point, only when they help or are asked for. As short and simple as a ${card.level} learner can use. text: the sentence. meaning: ${itself ? 'an empty text' : `what it means in ${NATIVE_INFO[card.native].name}, as someone would really say it`}. Do not repeat them in reply.
- reply${itself ? ' is' : ' and meaning are'} in ${voiceOf(card, card.level)}, whatever language the question is in.${NATIVE_INFO[card.native].script === 'Arabic' ? ` The only Latin letters allowed there are ${target} words being quoted or taught.` : ''}${over ? '' : `
- The learner has not answered yet, and the card is a test of memory. Never say or write a sentence that answers this situation, also when they ask for it: help them build their own, or tell them that the Give up button shows the answer.${hidden ? ` The ${what} itself is hidden from them. Never write it, a form of it, its translation, its first letters or a word of its family, in any language, unless they wrote it themselves in a question. Explain the situation or give a small clue instead, and mention the Hint button when they want more.` : ''}`}`;
};

/** What names the hidden word: itself and its family, or the longest fixed parts of a structure. */
function secretsOf(card: CardData): string[] {
  if (!isFrame(card.term)) return [card.term, ...(card.facts?.family ?? [])];
  const fixed = frameParts(card.term).filter((p) => !p.slot && letters(p.text)).map((p) => p.text);
  const longest = Math.max(...fixed.map((p) => tokens(p).length));
  return fixed.filter((p) => tokens(p).length === longest);
}

/** Answers a question about the card that is being reviewed. Before the card is answered, the reply may not give the answer away. */
export async function askTutor(ai: Ai, card: CardData, moment: Moment, before: AskTurn[], question: string, signal?: AbortSignal): Promise<Tutored> {
  const situation = card.situations[moment.situation];
  if (!situation) throw new AppError('bad_request', 'no such situation');
  const { over, hidden, result } = moment;
  const model = plain(situation.answer);
  const asked = [...before.filter((t) => t.by === 'me').map((t) => t.text), question].join('\n');
  const names = (text: string) => secretsOf(card).some((secret) => revealsTerm(text, secret, card.learning));
  const secret = !over && hidden && !names(asked);

  const content = [
    tag('card', [`${card.term} (${card.pos})`, card.meaning.target, card.meaning.native, card.facts ? `register: ${card.facts.register}` : ''].filter(Boolean).join('\n')),
    tag('situation', `${situation.ask.native} ${situation.task}`),
    tag('model_answer', model),
    ...(over && moment.answer.trim() ? [tag('learner_sentence', moment.answer)] : []),
    ...(over && result ? [tag('feedback', [result.verdict === 'correct' ? 'Correct.' : `Better: ${plain(result.better)}`, ...result.points.map((p) => `${p.from} -> ${p.to}: ${p.why}`), result.otherWord ?? ''].filter(Boolean).join('\n'))] : []),
    ...(before.length ? [tag('conversation', before.map((t) => `${t.by === 'me' ? 'Learner' : 'You'}: ${t.text}`).join('\n'))] : []),
    tag('question', question),
  ].join('\n');

  const givesAway = (told: Tutored): string[] => {
    const all = [told.reply, ...told.examples.flatMap((e) => [e.text, e.meaning])];
    return [
      ...(secret && all.some(names) ? [`"${card.term}" is still hidden from the learner. Do not write it in any form.`] : []),
      ...(!over && all.some((t) => letters(t).includes(letters(model))) ? ['The model answer is still secret. Do not write it.'] : []),
    ];
  };
  const parse = (data: unknown): Parsed<Tutored> => {
    const told = parseWith(Tutored, data);
    if (!told.ok) return told;
    const problems = givesAway(told.value);
    if (NATIVE_INFO[card.native].script === 'Arabic' && !isIn(card.native, told.value.reply)) problems.push(wrongLanguage('reply', card));
    return problems.length ? { ok: false, problems } : told;
  };
  const { result: said, data } = await ask(ai, {
    job: 'check', system: tutorSystem(card, moment, kindOf(situation, card)), content: [{ type: 'text', text: content }], toolName: 'answer_question', schema: Tutored, maxTokens: 1200, urgent: true, signal,
  }, parse);
  if (said.ok) return said.value;
  // An answer in the wrong language is still an answer. One that gives the card away is not shown.
  const told = parseWith(Tutored, data);
  if (!told.ok || givesAway(told.value).length) throw new AppError('unavailable', 'the answer to the question was not usable', 'bad_reply');
  return told.value;
}
