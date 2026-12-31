import { z } from 'zod';
import { app } from '@/lib/app';
import { CheckResult, MAX_ANSWER, RATINGS } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Review = z.object({
  cardId: z.string(), rating: z.enum(RATINGS), answer: z.string().max(MAX_ANSWER),
  /** Null when the AI did not check the answer. */
  result: CheckResult.nullable(),
  /** The answer was spoken, not typed. */
  aloud: z.boolean().optional(),
});

export const POST = route(async (request) => {
  const { store, refresher } = await app();
  const reviewed = store.review(await body(request, Review));
  // The card may have become easy: its new situations are ready long before it comes back.
  refresher.start();
  return reviewed;
});

/** Takes back the grade that was just given. */
export const DELETE = route(async (request) => (await app()).store.undoReview((await body(request, z.object({ cardId: z.string() }))).cardId));
