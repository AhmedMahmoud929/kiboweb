import { z } from 'zod';
import { app } from '@/lib/app';
import { MORE } from '@/lib/core/limits';
import { body, route } from '@/lib/http';
import { nextStep } from '@/lib/next-step';

export const dynamic = 'force-dynamic';
/** What the end of a session shows. */
export const GET = route(async () => {
  const { store, stories } = await app();
  const { tomorrow, held } = store.counts();
  return { streak: store.game.streak().count, goals: store.game.goals(), tomorrow, held, next: nextStep(store, stories, { fresh: true }) };
});

/** Some more cards for today only. */
export const POST = route(async (request) => {
  const { more } = await body(request, z.object({ more: z.enum(['new', 'reviews']) }));
  (await app()).store.addToToday({ new: 0, reviews: 0, [more]: MORE[more] });
});
