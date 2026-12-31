import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route } from '@/lib/http';
import { KEYS } from '@/lib/providers';

// An empty key removes the saved one.
export const POST = route(async (request) => {
  const { name, key } = await body(request, z.object({ name: z.enum(KEYS), key: z.string().trim().max(300) }));
  await (await app()).saveKey(name, key);
  return { state: (await app()).keys()[name] };
});
