/** What makes a day count for the streak: either is enough, and so are fewer reviews when that was all of them. */
export const DAY_NEEDS = { reviews: 5, minutes: 10 };
/** A day big enough to bring back a streak that ended. */
export const BIG_DAY = { reviews: 10, minutes: 20 };
/** Days in a row that earn a freeze. */
export const FREEZE_EVERY = 7;
export const freezesHeld = (streak: number) => (streak >= 100 ? 5 : 2);
/** How long a lost streak can be brought back, in days after the one that broke it. */
const MEND_DAYS = 3;
/** A shorter one is quicker to start again. */
const WORTH_MENDING = 3;

/** `none` is a day before the first study or after today. */
export type DayState = 'studied' | 'frozen' | 'missed' | 'today' | 'none';

export interface Streak {
  /** Days studied in a row. Frozen days keep it and are not counted. */
  count: number;
  longest: number;
  freezes: number;
  /** Study days until the next freeze, null when no more can be held. */
  nextFreeze: number | null;
  /** Days missed just before today that a freeze covered, while today is not done yet. */
  frozen: number;
  /** A streak that ended and comes back with one big day, `until` that day at the latest. */
  lost: { count: number; until: number } | null;
  stateOf: (day: number) => DayState;
}

/** Goes through the days once, from the first one studied. */
export function streakOf(done: ReadonlySet<number>, today: number, isBig: (day: number) => boolean = () => false): Streak {
  const states = new Map<number, DayState>();
  let count = 0;
  let longest = 0;
  let freezes = 0;
  let frozen = 0;
  let lost: { count: number; until: number; from: number } | null = null;
  let first = today;
  for (const day of done) if (day < first) first = day;

  for (let day = first; day <= today; day++) {
    if (lost && day > lost.until) lost = null;
    if (done.has(day)) {
      states.set(day, 'studied');
      count++;
      if (count % FREEZE_EVERY === 0) freezes = Math.min(freezesHeld(count), freezes + 1);
      if (lost && isBig(day)) {
        for (let d = lost.from; d < day; d++) if (states.get(d) === 'missed') states.set(d, 'frozen');
        count += lost.count;
        lost = null;
      }
      frozen = 0;
    } else if (day === today) {
      states.set(day, 'today');
    } else if (count > 0 && freezes > 0) {
      states.set(day, 'frozen');
      freezes--;
      frozen++;
    } else {
      states.set(day, 'missed');
      // Studying a little after a loss does not make the big one be forgotten.
      if (count >= WORTH_MENDING && count > (lost?.count ?? 0)) lost = { count, until: day + MEND_DAYS, from: day - frozen };
      count = 0;
      frozen = 0;
    }
    longest = Math.max(longest, count);
  }
  return {
    count, longest, freezes, frozen, nextFreeze: freezes < freezesHeld(count) ? FREEZE_EVERY - (count % FREEZE_EVERY) : null,
    lost: lost && { count: lost.count, until: lost.until }, stateOf: (day) => states.get(day) ?? 'none',
  };
}

/** Days at which the flame grows and changes its colour. */
export const FLAMES = [1, 3, 7, 30, 100];
/** 0 is not lit, 5 is the last one. */
export const flameOf = (count: number) => FLAMES.filter((n) => count >= n).length;
