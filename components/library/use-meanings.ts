import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client/api';
import type { Phrase } from '@/lib/core/phrases';
import type { Native } from '@/lib/languages';

/** The line being read shouldn't wait for many others. */
const FIRST = 4;
const MANY = 24;
/** Lines are asked for before they are reached. */
const AHEAD = 10;
const LONGEST = 600;
const keyOf = (text: string) => text.trim().slice(0, LONGEST);

/** The translations of the lines from `at` on, asked for in groups, a little ahead of the reading. */
export function useMeanings(phrases: Phrase[], at: number, wanted: boolean) {
  const [known, setKnown] = useState<ReadonlyMap<string, { meaning: string; native: Native }>>(new Map());
  const [failed, setFailed] = useState(false);
  const asked = useRef(new Set<string>());
  const leaving = useRef(new AbortController());
  useEffect(() => {
    leaving.current = new AbortController();
    return () => { leaving.current.abort(); asked.current.clear(); };
  }, []);

  useEffect(() => {
    if (!wanted || failed) return;
    const { signal } = leaving.current;
    const missing = (i: number) => { const text = keyOf(phrases[i]?.text ?? ''); return text !== '' && !asked.current.has(text); };
    for (let i = at; i <= Math.min(at + AHEAD, phrases.length - 1); i++) {
      if (!missing(i)) continue;
      const lines = new Set<string>();
      for (let k = i; k < phrases.length && lines.size < (i === at ? FIRST : MANY); k++) if (missing(k)) lines.add(keyOf(phrases[k]!.text));
      const group = [...lines];
      for (const line of group) asked.current.add(line);
      api<{ native: Native; meanings: string[] }>('POST', 'translate/lines', { lines: group }, signal).then(
        ({ native, meanings }) => setKnown((was) => new Map([...was, ...group.map((line, n) => [line, { meaning: meanings[n] ?? '', native }] as const)])),
        () => { if (signal.aborted) return; for (const line of group) asked.current.delete(line); setFailed(true); },
      );
    }
  }, [phrases, at, wanted, failed]);

  return { of: (text: string) => known.get(keyOf(text)), failed, again: useCallback(() => setFailed(false), []) };
}
