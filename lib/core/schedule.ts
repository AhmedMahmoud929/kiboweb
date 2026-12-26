import { createEmptyCard, fsrs, Rating as Grade, StrategyMode, type AbstractScheduler, type Card } from 'ts-fsrs';
import type { Next, Rating } from '../contract';
import { endOfDay } from '../days';

const GRADES = { again: Grade.Again, hard: Grade.Hard, good: Grade.Good, easy: Grade.Easy } as const;

const scheduler = fsrs({
  request_retention: 0.9,
  enable_short_term: false,
  enable_fuzz: process.env.NODE_ENV !== 'test',
});

// The default fuzz seed includes the review time, so the date under a button would differ from the saved one.
scheduler.useStrategy(StrategyMode.SEED, function (this: AbstractScheduler) {
  const card = this.current;
  return `${card.due.getTime()}_${card.reps}_${card.difficulty * card.stability}`;
});

export function schedule(card: Card, rating: Rating, now: number): Card {
  // ts-fsrs rejects a review dated before the previous one, which a changed clock produces.
  const at = Math.max(now, card.last_review?.getTime() ?? now);
  const next = scheduler.next(card, new Date(at), GRADES[rating]).card;
  // A day of 25 hours would bring back a card reviewed just after midnight the same evening.
  return { ...next, due: new Date(Math.max(next.due.getTime(), endOfDay(at) + 1)) };
}

/** When the card would come back for each way to grade it. */
export function ratingPreview(card: Card, now: number): Next {
  const due = (rating: Rating) => schedule(card, rating, now).due.getTime();
  return { again: due('again'), hard: due('hard'), good: due('good'), easy: due('easy') };
}

export const newCard = (now: number): Card => createEmptyCard(new Date(now));

/** JSON turns dates into text. */
export function readCard(json: string): Card {
  const card = JSON.parse(json) as Card;
  return { ...card, due: new Date(card.due), ...(card.last_review ? { last_review: new Date(card.last_review) } : {}) };
}
