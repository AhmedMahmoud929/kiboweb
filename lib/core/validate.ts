import type { CardData, Cefr, HelpWord, Situation } from '../contract';
import { explainsItself, isIn, NATIVE_INFO, type Tongues } from '../languages';
import { isFrame, marksFrame, revealsFrame } from './frame';
import { letters } from './term';
import { revealsTerm, usesTerm } from './words';

export const EXAMPLE_WORDS: Record<Cefr, number> = { A1: 7, A2: 9, B1: 14, B2: 18, C1: 20, C2: 22 };
const SLACK = 3;
/** A structure brings many words of its own. */
const FRAME_ROOM = 6;

type Pair = CardData['short'];
/** Where one language does both jobs, the second text of a pair is only "=". This puts the first one there. */
export function mirrored<T extends { situations: Situation[]; short?: Pair; meaning?: Pair }>(tongues: Tongues, written: T): T {
  if (!explainsItself(tongues)) return written;
  const both = ({ native }: Pair): Pair => ({ native, target: native });
  return {
    ...written, ...(written.short && { short: both(written.short) }), ...(written.meaning && { meaning: both(written.meaning) }),
    situations: written.situations.map((s) => ({ ...s, ask: { native: s.ask.native, target: `${s.ask.native} ${s.task}`.trim() } })),
  };
}

export const wrongLanguage = (field: string, { native }: Tongues) => `${field} must be in ${NATIVE_INFO[native].name}${NATIVE_INFO[native].script === 'Arabic' ? ', in Arabic letters' : ''}.`;

const marked = (text: string) => text.split('*')[1] ?? '';
const wordCount = (text: string) => text.replaceAll('*', '').split(/\s+/).filter(Boolean).length;

/** Help words must come from the answer, explain themselves and leave the studied word to the learner. */
function wordProblems(words: HelpWord[], answer: string, { term, ...tongues }: Pick<CardData, 'term' | 'learning' | 'native'>, at: string): string[] {
  const problems: string[] = [];
  const said = letters(answer);
  words.forEach(({ target, native }, i) => {
    const where = `${at}.words[${i}]`;
    if (isFrame(term) ? revealsFrame(target, term, tongues.learning) : usesTerm(target, term, tongues.learning)) problems.push(`${where}.target "${target}" must not contain "${term}" or a form of it.`);
    if (!letters(target) || !said.includes(letters(target))) problems.push(`${where}.target "${target}" must be written as in the answer.`);
    if (!isIn(tongues.native, native)) problems.push(wrongLanguage(`${where}.native`, tongues));
    if (explainsItself(tongues) && letters(native) === letters(target)) problems.push(`${where}.native must explain "${target}" with other words.`);
  });
  return problems;
}

/** What the schema cannot express. An empty list means the card can be used. */
export function cardProblems(card: CardData): string[] {
  const problems: string[] = [];
  const { learning, native, term } = card;
  const frame = isFrame(term);
  // Only English forms are known well enough to say that a marked word is the wrong one.
  const isMarked = (text: string) => (frame ? marksFrame(text, term, learning) : text.split('*').length !== 3 ? false : learning === 'en' ? usesTerm(marked(text), card.term, learning) : Boolean(letters(marked(text))));
  const itself = explainsItself(card);
  // Two languages with the same letters share words, so there a match proves nothing. One language explaining itself gives the word away.
  const has = (text: string) => (frame ? revealsFrame : revealsTerm)(text, term, learning);
  const reveals = (text: string) => (itself || NATIVE_INFO[native].script === 'Arabic') && has(text);
  const max = EXAMPLE_WORDS[card.level] + (frame ? FRAME_ROOM : 0);
  const count = wordCount(card.example);
  if (count > max + SLACK) problems.push(`example has ${count} words; at most ${max}.`);
  if (!isMarked(card.example)) problems.push(`example must mark a form of "${card.term}" between asterisks.`);
  for (const [name, text] of [['short.native', card.short.native], ['meaning.native', card.meaning.native]] as const)
    if (!isIn(native, text)) problems.push(wrongLanguage(name, card));
    else if (itself && has(text)) problems.push(`${name} must explain "${term}" without using it.`);
  if (card.worth && !isIn(native, card.worth.why)) problems.push(wrongLanguage('worth.why', card));
  card.situations.forEach((s, i) => {
    const at = `situations[${i}]`;
    if (!isMarked(s.answer)) problems.push(`${at}.answer must use "${card.term}" between asterisks.`);
    if (!isIn(native, s.ask.native)) problems.push(wrongLanguage(`${at}.ask.native`, card));
    if (!isIn(native, s.task)) problems.push(wrongLanguage(`${at}.task`, card));
    if (reveals(s.task)) problems.push(`${at}.task must not contain "${card.term}".`);
    if (has(s.ask.target)) problems.push(`${at}.ask.target must not contain "${card.term}".`);
    if (reveals(s.ask.native)) problems.push(`${at}.ask.native must not contain "${card.term}".`);
    problems.push(...wordProblems(s.words, s.answer, card, at));
  });
  return problems;
}
