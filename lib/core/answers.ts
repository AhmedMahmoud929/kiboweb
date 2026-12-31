import { MAX_TERM } from '../contract';
import { lower } from './lower';

export const plain = (marked: string): string => marked.replaceAll('*', '');

const BULLET = /^\s*(?:[•·‣▪◦]|[-*–—](?=\s)|\d{1,3}[.)](?=\s)|\[[ x]?\])\s*/i;

/** One word or phrase per line; bullets and numbers of a pasted list are dropped, and so are repeats. */
export function parseWords(text: string): string[] {
  let lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 1) lines = (lines[0] ?? '').split(/[,،]/);
  const found = new Map<string, string>();
  for (const line of lines) {
    const word = line.replace(BULLET, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TERM).trim();
    const key = lower(word);
    if (word && !found.has(key)) found.set(key, word);
  }
  return [...found.values()];
}
