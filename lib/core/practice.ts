import { OWNED } from '../contract';

/** One short step of practising a structure: hearing it, finishing a sentence, saying one with help, or from memory. `index` is the beginning or the situation. */
export interface Step { kind: 'hear' | 'finish' | 'say' | 'recall'; index: number }

/** The way through one structure, and the situation that is kept for when one goes wrong. Begun ones only need a line from memory. */
export function stepsOf(right: number): { steps: Step[]; spare: Step | null } {
  if (right > 0 && right < OWNED) return { steps: [{ kind: 'hear', index: 0 }, { kind: 'recall', index: 2 }], spare: { kind: 'recall', index: 1 } };
  const again = right >= OWNED;
  return {
    steps: [{ kind: 'hear', index: 0 }, { kind: 'finish', index: again ? 1 : 0 }, { kind: 'say', index: again ? 2 : 0 }, { kind: 'recall', index: 1 }],
    spare: again ? null : { kind: 'recall', index: 2 },
  };
}

/** What to practise next: structures already begun first, the ones just seen (`after`) last, owned ones never. */
export function nextUp<T extends { id: string; right: number }>(rows: T[], after: readonly string[] = []): T[] {
  const rank = (r: T) => (after.includes(r.id) ? 2 : r.right ? 0 : 1);
  return rows.filter((r) => r.right < OWNED).sort((a, b) => rank(a) - rank(b));
}
