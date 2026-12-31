import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route, type Params } from '@/lib/http';

/** How a finished conversation should have gone. It goes on being written when the page is left. */
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { round } = await body(request, z.object({ round: z.string() }));
  return (await app()).talks.ideal((await params).id, round);
});
