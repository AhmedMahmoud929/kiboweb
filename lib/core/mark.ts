import type { Learning } from '../languages';
import { isFrame, markFrame } from './frame';
import { tokens, isFormOf, keyWord } from './words';

/**
 * Puts the asterisks back in a sentence edited by hand: around the whole phrase when its words are together,
 * otherwise around the word that carries it. Null when the word was not found in the sentence.
 * `before` is the sentence before the edit: in most languages only it knows an irregular form.
 */
export function markTerm(text: string, term: string, learning: Learning, before = ''): string | null {
  if (isFrame(term)) return markFrame(text, term, learning) ?? (/\*[^*]+\*/.test(text) ? text : null);
  // Asterisks typed by hand say it best.
  if (learning !== 'en' && /^[^*]*\*[^*]+\*[^*]*$/.test(text)) return text;
  const plain = text.replaceAll('*', '').replace(/\s+/g, ' ').trim();
  const found = [...plain.matchAll(/[\p{L}\p{N}'’]+/gu)].map((m) => ({ from: m.index, to: m.index + m[0].length, word: tokens(m[0])[0] ?? '' }));
  const wanted = tokens(term);
  const key = keyWord(term, learning);
  const old = tokens(before.split('*')[1] ?? '');
  const whole = found.findIndex((_, i) => wanted.every((w, j) => isFormOf(found[i + j]?.word ?? '', w, learning)));
  const same = old.length ? found.findIndex((_, i) => old.every((w, j) => found[i + j]?.word === w)) : -1;
  const [first, last] = same >= 0 ? [found[same], found[same + old.length - 1]]
    : whole >= 0 ? [found[whole], found[whole + wanted.length - 1]] : Array(2).fill(found.find((f) => isFormOf(f.word, key, learning)));
  if (!first || !last) return null;
  return `${plain.slice(0, first.from)}*${plain.slice(first.from, last.to)}*${plain.slice(last.to)}`;
}

/** Splits "الاجتماع بكرة. قول لمديرك." into the moment and its last line, which is the task. */
export function splitTask(text: string): { ask: string; task: string } | null {
  const flat = text.replace(/\s+/g, ' ').trim();
  const m = /^(.*[.!؟?])\s+([^.!؟?]+[.!؟?]*)$/u.exec(flat);
  return m?.[1] && m[2] ? { ask: m[1], task: m[2] } : null;
}
