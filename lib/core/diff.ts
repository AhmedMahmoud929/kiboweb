import type { Part } from '../contract';
import { letters } from './term';

/** Lays the repaired sentence over the learner's own, word by word. Case and punctuation are not corrections. */
export function diffWords(said: string, better: string): Part[] {
  const a = said.trim().split(/\s+/).filter(Boolean);
  const b = better.trim().split(/\s+/).filter(Boolean);
  const same = (i: number, j: number) => letters(a[i] ?? '') === letters(b[j] ?? '');
  // Length of the longest common run of words from i and j on.
  const left = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const at = (i: number, j: number) => left[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) (left[i] ??= [])[j] = same(i, j) ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));

  const out: Part[] = [];
  const push = (t: string, k: Part['k']) => {
    const last = out.at(-1);
    if (last?.k === k) last.t += ` ${t}`;
    else out.push({ t, k });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) {
      push(a[i++] ?? '', 'plain');
      j++;
    } else if (i < a.length && (j >= b.length || at(i + 1, j) >= at(i, j + 1))) push(a[i++] ?? '', 'cut');
    else push(b[j++] ?? '', 'added');
  }
  return out;
}
