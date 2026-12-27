import { MAX_ANSWER, MAX_POINTS, type CardData, type Cefr, type CheckResult, type Lesson, type PracticeStep } from '../contract';
import { NATIVE_INFO, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { diffWords } from './diff';
import { AppError } from './errors';
import { isFrame } from './frame';
import { checkSystem, tag } from './prompts';
import { Checked } from './schemas';
import { letters } from './term';
import { isFormOf, tokens } from './words';

const WHY_MAX = 160;

const correct = (answer: string, otherWord: string | null = null): CheckResult => ({ verdict: 'correct', said: [{ t: answer, k: 'plain' }], better: answer, points: [], otherWord });

const clean = (text: string): string => {
  const answer = text.trim().normalize('NFC').replace(/\s+/g, ' ').slice(0, MAX_ANSWER);
  if (!letters(answer)) throw new AppError('bad_request', 'the answer is empty');
  return answer;
};

export async function checkAnswer(ai: Ai, card: CardData, index: number, text: string, signal?: AbortSignal): Promise<CheckResult> {
  const situation = card.situations[index];
  if (!situation) throw new AppError('bad_request', 'no such situation');
  const answer = clean(text);
  const model = situation.answer.replaceAll('*', '');
  // The model answer itself needs no AI.
  if (letters(answer) === letters(model)) return correct(answer);
  return judge(ai, card, answer, [tag('situation', situation.ask.target), tag('model_answer', model)], [model], signal);
}

/** A sentence said while practising a structure. */
export async function checkPractice(ai: Ai, lesson: Lesson, step: PracticeStep, index: number, text: string, signal?: AbortSignal): Promise<CheckResult> {
  if (step === 'say') return checkAnswer(ai, lesson.card, index, text, signal);
  const answer = clean(text);
  const given = lesson.starts[index];
  if (given === undefined) throw new AppError('bad_request', 'no such exercise');
  if (letters(answer) === letters(given)) throw new AppError('bad_request', 'Finish the sentence first.');
  return judge(ai, lesson.card, answer, [tag('finish', given)], [given], signal);
}

/** An answer to the question after a story: no word has to be in it. */
export function checkTalk(ai: Ai, learner: Tongues & { level: Cefr }, question: string, text: string, signal?: AbortSignal): Promise<CheckResult> {
  return judge(ai, { ...learner, term: '' }, clean(text), [tag('question', question)], [question], signal);
}

type Judged = Tongues & { level: Cefr; term: string; meaning?: CardData['meaning'] };
/** `card.term` is empty when there is no word to use. */
async function judge(ai: Ai, card: Judged, answer: string, task: string[], sources: string[], signal?: AbortSignal): Promise<CheckResult> {
  const talk = !card.term;
  const content = [...(talk ? [] : [tag('word', card.term), tag('meaning', card.meaning?.target ?? '')]), ...task, tag('learner_sentence', answer)].join('\n');
  const parse = (data: unknown): Parsed<CheckResult> => {
    // A point too many is no reason to throw away a verdict.
    const parsed = parseWith(Checked, tidy(data, talk));
    if (!parsed.ok) return parsed;
    const problems = [...pointProblems(parsed.value, answer), ...latinProblems(parsed.value, card, [answer, parsed.value.better, card.term, ...sources])];
    return problems.length ? { ok: false, problems } : { ok: true, value: shape(answer, parsed.value) };
  };
  const { result, data } = await ask(ai, {
    job: 'check', system: checkSystem(card.level, card, isFrame(card.term), talk), content: [{ type: 'text', text: content }], toolName: 'check_sentence', schema: Checked, maxTokens: 1200, urgent: true, signal,
  }, parse);
  if (result.ok) return result.value;
  // A verdict with an unusable explanation is still worth showing, without the explanation.
  const parsed = parseWith(Checked, tidy(data, talk));
  if (!parsed.ok) throw new AppError('unavailable', 'the AI reply for the check was not usable', 'bad_reply');
  return shape(answer, parsed.value);
}

/** True when the words of `phrase` are in `sentence`, whole and in that order, whatever the case and punctuation. */
export function has(sentence: string, phrase: string): boolean {
  const words = (text: string) => text.split(/\s+/).map(letters).filter(Boolean);
  const all = words(sentence);
  const wanted = words(phrase);
  return wanted.length > 0 && all.some((_, i) => wanted.every((w, j) => all[i + j] === w));
}

function pointProblems(c: Checked, answer: string): string[] {
  const problems: string[] = [];
  if (c.verdict === 'fix' && !c.points.length) problems.push('points must not be empty when the verdict is fix.');
  if (c.verdict === 'correct' && !c.usedWord && !c.otherWord) problems.push('otherWord must explain the difference when the given word was not used.');
  for (const { from, to, why } of c.points) {
    if (!has(c.better, to)) problems.push(`points: to "${to}" must be written exactly as in better.`);
    if (!has(answer, from)) problems.push(`points: from "${from}" must be the learner's exact words.`);
    if (letters(from) === letters(to)) problems.push(`points: from and to are both "${to}".`);
    if (why.length > WHY_MAX) problems.push(`points: why must be one short sentence, at most ${WHY_MAX} characters.`);
  }
  return problems;
}

/** In Arabic explanations, a Latin word that is in none of the sentences is most likely Arabic in Latin letters ("bas"). */
export function strayLatin(texts: string[], { learning, native }: Tongues, sources: string[]): string[] {
  if (NATIVE_INFO[native].script !== 'Arabic') return [];
  const known = sources.flatMap(tokens);
  const stray = texts
    .flatMap((text) => text.replaceAll('’', "'").match(/[\p{Script=Latin}']+/gu) ?? [])
    .map((w) => w.toLowerCase().replace(/^'+|'+$/g, ''))
    .filter((w) => w && !known.some((k) => k === w || isFormOf(k, w, learning) || isFormOf(w, k, learning)));
  return [...new Set(stray)];
}
function latinProblems(c: Checked, tongues: Tongues, sources: string[]): string[] {
  const stray = strayLatin([c.otherWord ?? '', ...c.points.map((p) => p.why)], tongues, sources);
  return stray.length ? [`why and otherWord must be in Arabic letters: ${stray.join(', ')} is not a word being taught.`] : [];
}

function tidy(data: unknown, talk: boolean): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const { points } = data as { points?: unknown };
  return { ...data, ...(Array.isArray(points) ? { points: points.slice(0, MAX_POINTS) } : {}), ...(talk ? { usedWord: true, otherWord: null } : {}) };
}

/** Makes the reply fit the page whatever it said. */
function shape(answer: string, c: Checked): CheckResult {
  // A repair that changes nothing but a comma or a capital letter is not a repair.
  if (c.verdict === 'correct' || letters(answer) === letters(c.better)) return correct(answer, c.usedWord ? null : c.otherWord);
  const points = c.points.filter((p) => has(c.better, p.to) && has(answer, p.from) && letters(p.from) !== letters(p.to));
  return { verdict: 'fix', said: diffWords(answer, c.better), better: c.better, points, otherWord: null };
}
