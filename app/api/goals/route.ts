import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_DAILY } from '@/lib/contract';
import { BADGES, MOST_GOALS, RANGE, TASKS, type BadgeId } from '@/lib/core/goals';
import { body, route } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const GET = route(async () => (await app()).store.game.goals());

const Seen = z.object({ day: z.boolean(), tasks: z.boolean(), badges: z.array(z.enum(BADGES.map((b) => b.id) as [BadgeId, ...BadgeId[]])) });
/** What was celebrated is not celebrated again. */
export const POST = route(async (request) => (await app()).store.game.seen(await body(request, Seen)));

const Mine = z.object({
  goals: z.array(z.object({ kind: z.enum(TASKS), target: z.number().int().min(1) }).refine((t) => t.target <= RANGE[t.kind].most, 'too much for one day'))
    .min(1).max(MOST_GOALS).refine((all) => new Set(all.map((t) => t.kind)).size === all.length, 'a goal is there twice').nullable(),
  /** The minutes a day of before, for Undo. */
  plan: z.number().int().min(1).max(MAX_DAILY).optional(),
});
/** The goals of every day: chosen, or null to have them picked. */
export const PATCH = route(async (request) => {
  const { goals, plan } = await body(request, Mine);
  const { game } = (await app()).store;
  game.setMine(goals, plan);
  return game.goals();
});
