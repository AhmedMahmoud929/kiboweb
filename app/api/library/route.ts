import { z } from 'zod';
import { app } from '@/lib/app';
import { SERIES, SHOWN, SOURCES, TOPICS } from '@/lib/contract';
import { body, route } from '@/lib/http';

export const dynamic = 'force-dynamic';
const Ask = z.discriminatedUnion('do', [
  z.object({ do: z.literal('find'), source: z.enum(SOURCES).nullable(), topic: z.enum(TOPICS).nullable(), series: z.enum(SERIES).nullable(), show: z.enum(SHOWN), q: z.string().max(100), from: z.number().int().min(0) }),
  z.object({ do: z.literal('again') }),
]);

export const GET = route(async () => (await app()).library.state());
export const POST = route(async (request) => {
  const ask = await body(request, Ask);
  const { library } = await app();
  if (ask.do === 'find') return library.find(ask);
  library.open(true);
  return library.state();
});
