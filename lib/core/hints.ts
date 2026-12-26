import { frameParts, isFrame } from './frame';

export type HintStep = 'meaning' | 'words' | 'letters' | 'start';

const split = (text: string) => text.split(/\s+/).filter(Boolean);
const bare = (words: string[]) => words.join(' ').replace(/[.,;:!?…]+$/, '');

/** The opening of the model answer without giving away the studied word; empty when there is nothing else to show. */
export function sentenceStart(marked: string): string {
  const parts = marked.split('*');
  // A structure: what goes in its slots.
  if (parts.length > 3) return parts.filter((_, i) => i % 2 === 0).map((t) => bare(split(t))).filter((t) => /\p{L}/u.test(t)).map((t) => t.replace(/^[^\p{L}\p{N}]+/u, '')).join(' … ');
  const [head = '', , tail = ''] = parts;
  // Letters touching the studied word belong to it: "re*do*", "*postpone*d".
  const before = split(head.replace(/\S+$/, ''));
  if (before.length >= 2) return `${bare(before.slice(0, 5))} …`;
  const after = split(tail.replace(/^\S+/, ''));
  if (after.length) return `… ${bare(after.slice(0, 5))} …`;
  return before.length ? `${bare(before)} …` : '';
}

/** What each press shows: what the word means first, which says least about how it is written. After the last one comes the answer. */
export function hintSteps(hidden: boolean, start: string): HintStep[] {
  return ['meaning', 'words', ...(hidden ? (['letters'] as const) : []), ...(start ? (['start'] as const) : [])];
}

/** One entry per character. The first half of the letters is shown; spaces and hyphens always are. */
export function firstLetters(term: string): { char: string; kind: 'shown' | 'hidden' | 'gap' }[] {
  // Of a structure: the first letter of each fixed word, and its slots.
  if (isFrame(term)) return frameParts(term).flatMap(({ text, slot }) => (slot ? [{ char: '…', kind: 'gap' as const }] : [...text].map((char, i, all) => ({ char, kind: !/[\p{L}\p{N}]/u.test(char) ? 'gap' as const : /[\p{L}\p{N}'’]/u.test(all[i - 1] ?? '') ? 'hidden' as const : 'shown' as const }))));
  const chars = Array.from(term);
  let left = Math.ceil(chars.filter((c) => /[\p{L}\p{N}]/u.test(c)).length / 2);
  return chars.map((char) => (!/[\p{L}\p{N}]/u.test(char) ? { char, kind: 'gap' } : left-- > 0 ? { char, kind: 'shown' } : { char, kind: 'hidden' }));
}
export const letterCount = (term: string): number => Array.from(term).filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
