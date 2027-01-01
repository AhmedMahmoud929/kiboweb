import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route, type Params } from '@/lib/http';

/** The score of a finished round that has none yet. */
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { round } = await body(request, z.object({ round: z.string() }));
  return (await app()).talks.score((await params).id, round);
});
