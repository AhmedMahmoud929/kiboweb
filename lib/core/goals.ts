/** The daily goals. `minutes` is all study of the day, `focus` minutes without a stop, `clean` a review answer without a fix, `aloud` a spoken one. */
export const TASKS = ['minutes', 'focus', 'words', 'verbs', 'reviews', 'clean', 'aloud', 'sentences', 'story', 'episode', 'talk'] as const;
export type TaskKind = (typeof TASKS)[number];
export interface Task { kind: TaskKind; target: number }

/** What a goal starts with when it is chosen, how much one step changes it, and the most it can be. */
export const RANGE: Record<TaskKind, { start: number; step: number; most: number }> = {
  minutes: { start: 30, step: 5, most: 600 }, focus: { start: 20, step: 5, most: 180 },
  words: { start: 10, step: 5, most: 50 }, verbs: { start: 5, step: 1, most: 50 },
  reviews: { start: 20, step: 5, most: 300 }, clean: { start: 10, step: 5, most: 300 }, aloud: { start: 5, step: 5, most: 300 },
  sentences: { start: 3, step: 1, most: 50 }, story: { start: 1, step: 1, most: 5 }, episode: { start: 1, step: 1, most: 10 },
  talk: { start: 1, step: 1, most: 10 },
};
/** More than this is not a plan for one day. */
export const MOST_GOALS = 5;

/** What the tasks of a day are chosen from. */
export interface Situation {
  day: number;
  /** Reviews waiting, with those already done today. */
  work: number;
  /** More new words wait than a day brings. */
  full?: boolean;
  /** Answers were spoken before, so the microphone works. */
  speaks: boolean;
  /** There are structures to practise. */
  structures: boolean;
  /** A chapter is there to read. */
  story: boolean;
  /** A scene was talked or written about before, so this one is known. */
  talks: boolean;
}

/** With more reviews than this waiting, adding words only makes it worse. */
const FEW = 10;
const turn = <T>(day: number, of: readonly T[]): T | undefined => of[day % of.length];

/** Three tasks that can all be done today: reviews, something to say or read, and new words or time. */
export function pickTasks({ day, work, full = false, speaks, structures, story, talks }: Situation): Task[] {
  const practice: Task[] = [
    ...(speaks && work >= 5 ? [{ kind: 'aloud' as const, target: 5 }] : []),
    ...(structures ? [{ kind: 'sentences' as const, target: 3 }] : []),
    ...(story ? [{ kind: 'story' as const, target: 1 }] : []),
    ...(talks ? [{ kind: 'talk' as const, target: 1 }] : []),
    ...(work >= 8 ? [{ kind: 'clean' as const, target: 5 }] : []),
  ];
  const add: Task = day % 2 ? { kind: 'words', target: 10 } : { kind: 'verbs', target: 5 };
  const focus: Task = { kind: 'focus', target: turn(day, [15, 30, 20]) ?? 15 };
  const chosen = [
    work >= 5 ? { kind: 'reviews' as const, target: Math.min(work, turn(day, [10, 20, 15]) ?? 10) } : null,
    turn(day, practice) ?? null,
    work > FEW || full ? focus : add,
    focus,
    // The words just added can be reviewed at once.
    { kind: 'reviews' as const, target: 5 },
  ].filter((t) => t !== null);
  return chosen.filter((t, i) => chosen.findIndex((o) => o.kind === t.kind) === i).slice(0, 3);
}

/** What badges are earned with. Hours, words and the others are counted over all languages. */
export const MEASURES = ['streak', 'hours', 'words', 'reviews', 'aloud', 'owned', 'chapters', 'focus', 'full', 'episodes', 'shadowed', 'known', 'clean'] as const;
export type Measure = (typeof MEASURES)[number];

/** Each has its own drawing in public/badges. Never change an id: it is saved with the day it was earned. */
export const BADGES = [
  { id: 'streak-3', of: 'streak', need: 3, name: 'First sparks' },
  { id: 'streak-7', of: 'streak', need: 7, name: 'A week on fire' },
  { id: 'streak-14', of: 'streak', need: 14, name: 'Torchbearer' },
  { id: 'streak-30', of: 'streak', need: 30, name: 'Blue flame' },
  { id: 'streak-60', of: 'streak', need: 60, name: 'Eruption' },
  { id: 'streak-100', of: 'streak', need: 100, name: 'Unstoppable' },
  { id: 'streak-365', of: 'streak', need: 365, name: 'Dragon year' },
  { id: 'hours-1', of: 'hours', need: 1, name: 'Wake-up call' },
  { id: 'hours-10', of: 'hours', need: 10, name: 'Warmed up' },
  { id: 'hours-25', of: 'hours', need: 25, name: 'Setting sail' },
  { id: 'hours-50', of: 'hours', need: 50, name: 'Base camp' },
  { id: 'hours-100', of: 'hours', need: 100, name: 'Above the clouds' },
  { id: 'hours-200', of: 'hours', need: 200, name: 'Summit' },
  { id: 'hours-400', of: 'hours', need: 400, name: 'Lift-off' },
  { id: 'words-10', of: 'words', need: 10, name: 'First seeds' },
  { id: 'words-50', of: 'words', need: 50, name: 'Pocketful' },
  { id: 'words-100', of: 'words', need: 100, name: 'In bloom' },
  { id: 'words-250', of: 'words', need: 250, name: 'Treasure chest' },
  { id: 'words-500', of: 'words', need: 500, name: 'Whole garden' },
  { id: 'words-1000', of: 'words', need: 1000, name: 'A world of words' },
  { id: 'reviews-25', of: 'reviews', need: 25, name: 'First lift' },
  { id: 'reviews-100', of: 'reviews', need: 100, name: 'Steady hands' },
  { id: 'reviews-500', of: 'reviews', need: 500, name: 'Wise owl' },
  { id: 'reviews-1000', of: 'reviews', need: 1000, name: 'Iron memory' },
  { id: 'reviews-5000', of: 'reviews', need: 5000, name: 'Slow and steady' },
  { id: 'aloud-10', of: 'aloud', need: 10, name: 'Chatty parrot' },
  { id: 'aloud-50', of: 'aloud', need: 50, name: 'Out loud' },
  { id: 'aloud-250', of: 'aloud', need: 250, name: 'Loud and clear' },
  { id: 'owned-1', of: 'owned', need: 1, name: 'The first key' },
  { id: 'owned-5', of: 'owned', need: 5, name: 'Builder' },
  { id: 'owned-20', of: 'owned', need: 20, name: 'Architect' },
  { id: 'owned-50', of: 'owned', need: 50, name: 'Sentence machine' },
  { id: 'chapters-1', of: 'chapters', need: 1, name: 'Page one' },
  { id: 'chapters-5', of: 'chapters', need: 5, name: 'Story lamp' },
  { id: 'chapters-20', of: 'chapters', need: 20, name: 'Bookworm' },
  { id: 'chapters-50', of: 'chapters', need: 50, name: 'Storyteller' },
  { id: 'focus-15', of: 'focus', need: 15, name: 'In the zone' },
  { id: 'focus-30', of: 'focus', need: 30, name: 'Deep focus' },
  { id: 'focus-60', of: 'focus', need: 60, name: 'Deep dive' },
  { id: 'full-1', of: 'full', need: 1, name: 'Perfect day' },
  { id: 'full-10', of: 'full', need: 10, name: 'Clean sweep' },
  { id: 'full-30', of: 'full', need: 30, name: 'Royal month' },
  { id: 'episodes-1', of: 'episodes', need: 1, name: 'Movie night' },
  { id: 'episodes-10', of: 'episodes', need: 10, name: 'On air' },
  { id: 'episodes-50', of: 'episodes', need: 50, name: 'Premiere' },
  { id: 'shadowed-10', of: 'shadowed', need: 10, name: 'Echo' },
  { id: 'shadowed-200', of: 'shadowed', need: 200, name: 'In tune' },
  { id: 'known-10', of: 'known', need: 10, name: 'It sticks' },
  { id: 'known-100', of: 'known', need: 100, name: 'Anchored' },
  { id: 'clean-50', of: 'clean', need: 50, name: 'Not just luck' },
] as const satisfies readonly { id: string; of: Measure; need: number; name: string }[];
export type BadgeId = (typeof BADGES)[number]['id'];
