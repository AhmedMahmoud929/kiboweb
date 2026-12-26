// Sentence structures: fixed words with [slots] in brackets, "The thing about [topic] is that [what you think]".
import type { Learning } from '../languages';
import { letters } from './term';
import { isFormOf, tokens } from './words';

/** A card teaches a structure when its term has a slot. No word is written with a bracket. */
export const isFrame = (term: string): boolean => term.includes('[');

export function frameParts(frame: string): { text: string; slot: boolean }[] {
  return frame.split(/(\[[^\]]*\])/).filter((t) => t.trim()).map((t) => (t.startsWith('[') ? { text: t.slice(1, -1).trim(), slot: true } : { text: t, slot: false }));
}
const segments = (frame: string): string[][] => frameParts(frame).filter((p) => !p.slot).map((p) => tokens(p.text)).filter((w) => w.length);

/** For places with room for text only, and for reading aloud. */
export const frameText = (term: string): string => (isFrame(term) ? term.replace(/\[[^\]]*\]/g, '…') : term);
/** Two structures with the same fixed words are one, whatever their slots are called. */
export const frameKey = (frame: string): string => letters(segments(frame).flat().join(' '));

function findRun(words: string[], run: string[], from: number, learning: Learning): number {
  for (let i = from; i + run.length <= words.length; i++) if (run.every((w, j) => isFormOf(words[i + j] ?? '', w, learning))) return i;
  return -1;
}

/** Puts asterisks around the fixed words of the structure, in order. Null when one part of it is missing. */
export function markFrame(text: string, frame: string, learning: Learning): string | null {
  const plain = text.replaceAll('*', '').replace(/\s+/g, ' ').trim();
  const found = [...plain.matchAll(/[\p{L}\p{N}'’]+/gu)].map((m) => ({ from: m.index, to: m.index + m[0].length, word: tokens(m[0])[0] ?? '' }));
  const words = found.map((f) => f.word);
  let next = 0;
  let copied = 0;
  let out = '';
  for (const run of segments(frame)) {
    const at = findRun(words, run, next, learning);
    const [first, last] = [found[at], found[at + run.length - 1]];
    if (at < 0 || !first || !last) return null;
    out += `${plain.slice(copied, first.from)}*${plain.slice(first.from, last.to)}*`;
    copied = last.to;
    next = at + run.length;
  }
  return out ? out + plain.slice(copied) : null;
}

const markedWords = (text: string) => tokens(text.split('*').filter((_, i) => i % 2).join(' '));
/** Whether the marked words of a sentence are mostly the fixed words of the structure. Contractions and small changes are fine. */
export function marksFrame(text: string, frame: string, learning: Learning): boolean {
  const marked = markedWords(text);
  const fixed = segments(frame).flat();
  return marked.length > 0 && fixed.filter((w) => marked.some((m) => isFormOf(m, w, learning))).length * 2 >= fixed.length;
}

/** Whether the longest fixed part of the structure is in the text, which would give the answer away. */
export function revealsFrame(text: string, frame: string, learning: Learning): boolean {
  const longest = segments(frame).reduce<string[]>((a, b) => (b.length > a.length ? b : a), []);
  return longest.length > 0 && findRun(tokens(text), longest, 0, learning) >= 0;
}
