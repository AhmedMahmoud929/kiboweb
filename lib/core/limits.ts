// How many cards a day brings, with the rules of Anki's daily limits.
/** Cards of one kind each. A new one was never reviewed. */
export interface Cards { new: number; reviews: number }

/** What Anki starts with, and the most it takes. */
export const USUAL: Cards = { new: 20, reviews: 200 };
export const MOST_CARDS = 9999;
/** How many cards one press adds to today. */
export const MORE: Cards = { new: 10, reviews: 20 };
/** Seconds a review takes, to tell how long some of them will. */
const REVIEW_SECONDS = 35;
export const minutesFor = (cards: number) => Math.round((cards * REVIEW_SECONDS) / 60);

/** What of `waiting` comes today, and what waits for another day.
 * Reviews go first. A new card is a review too, so none is shown once the reviews of the day are used up. */
export function shareOf({ limit, more, done, waiting }: { limit: Cards; /** Added for today only. */ more: Cards; done: Cards; waiting: Cards }): { today: Cards; held: Cards } {
  // Cards added for today come on top of both limits: otherwise a full day of reviews would swallow them.
  const room = Math.max(0, limit.reviews + more.reviews + more.new - done.reviews - done.new);
  const reviews = Math.min(waiting.reviews, room);
  const fresh = Math.min(waiting.new, Math.max(0, limit.new + more.new - done.new), room - reviews);
  return { today: { new: fresh, reviews }, held: { new: waiting.new - fresh, reviews: waiting.reviews - reviews } };
}
