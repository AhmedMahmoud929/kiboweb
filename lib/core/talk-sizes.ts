import type { Cefr } from '../contract';

const of = (values: [number, number, number, number, number, number]) => (level: Cefr) => values[['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(level)] ?? values[2];
/** Lines of the learner in one conversation. */
export const linesOf = of([5, 6, 7, 8, 9, 9]);
/** Seconds of the first time someone talks alone. */
export const secondsOf = of([40, 60, 90, 120, 120, 120]);
/** Words of a text. */
export const wordsOf = of([30, 45, 70, 100, 140, 160]);

/** The same talk three times, each time in less: that is what makes speech faster. */
export const TELL_ROUNDS = 3;
export const timeOf = (level: Cefr, round: number) => Math.round((secondsOf(level) * ([1, 0.75, 0.5][Math.min(round, TELL_ROUNDS) - 1] ?? 0.5)) / 5) * 5;
