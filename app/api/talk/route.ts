import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_WISH, TALK_KINDS } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('fill') }),
  z.object({ do: z.literal('others') }),
  z.object({ do: z.literal('wish'), kind: z.enum(TALK_KINDS), wish: z.string().trim().min(3).max(MAX_WISH) }),
  z.object({ do: z.literal('blank') }),
]);
const provider = async () => (await app()).store.settings().jobs.write.provider;

export const dynamic = 'force-dynamic';
export const GET = route(async () => (await app()).talks.state(await provider()));
export const POST = route(async (request) => {
  const { talks } = await app();
  const action = await body(request, Action);
  if (action.do === 'wish') return { id: await talks.wish(action.kind, action.wish, AbortSignal.any([request.signal, AbortSignal.timeout(90_000)])) };
  if (action.do === 'blank') return { id: talks.blank() };
  if (action.do === 'others') TALK_KINDS.forEach((kind) => talks.others(kind));
  else talks.fill(true);
  return talks.state(await provider());
});
