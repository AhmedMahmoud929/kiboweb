import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route } from '@/lib/http';

export const POST = route(async (request) => {
  const { id, right } = await body(request, z.object({ id: z.string(), right: z.boolean() }));
  (await app()).store.talks.answered(id, right);
});
export const DELETE = route(async (request) => (await app()).store.talks.dropFix((await body(request, z.object({ id: z.string() }))).id));
