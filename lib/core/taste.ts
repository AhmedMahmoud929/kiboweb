import type { Genre, StoryTaste } from '../contract';

export const CHAPTERS = 3;
/** Cards that were reviewed at least once, and days with a review, before stories open. */
export const OPENS_AT = { cards: 15, days: 2 };
/** Fewer reviewed words than this give nothing to write from. */
export const FEWEST_WORDS = 5;

export const FIRST_TASTE: StoryTaste = { genres: ['mystery', 'funny'], length: 'medium', shape: 'mix', likes: '' };

/** The kind told longest ago, so that they take turns. `told` is newest first. */
export function nextGenre(genres: Genre[], told: Genre[]): Genre {
  const age = (g: Genre) => { const at = told.indexOf(g); return at < 0 ? Infinity : at; };
  return genres.reduce((best, g) => (age(g) > age(best) ? g : best));
}
export const nextTotal = (shape: StoryTaste['shape'], last: number | null): number =>
  (shape === 'single' ? 1 : shape === 'chapters' ? CHAPTERS : last === CHAPTERS ? 1 : CHAPTERS);

export interface Candidate { id: string; term: string; due: number; reps: number; /** When it was last got wrong or hard. */ missed: number | null }
const DAY = 86_400_000;
/** What was got wrong lately comes first, then what is due soon, then the rest. Words of the last chapters wait, unless they were got wrong since. */
export function pickWords<T extends Candidate>(cards: T[], { now, size, recent, frames }: { now: number; size: number; recent: { terms: string[]; at: number }; /** At most this many structures. */ frames: number }): T[] {
  const rank = (c: T) => {
    const wrong = c.missed !== null && now - c.missed < 14 * DAY;
    if (recent.terms.includes(c.term) && !(c.missed !== null && c.missed > recent.at)) return 4;
    return wrong ? 0 : c.reps === 0 ? 3 : c.due - now < 3 * DAY ? 1 : 2;
  };
  let left = frames;
  return cards.map((c) => ({ c, r: rank(c) }))
    .sort((a, b) => a.r - b.r || (a.r === 0 ? (b.c.missed ?? 0) - (a.c.missed ?? 0) : a.c.due - b.c.due))
    .map(({ c }) => c).filter((c) => !c.term.includes('[') || left-- > 0).slice(0, size);
}
