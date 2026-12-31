import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route, type Params } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('read') }),
  z.object({ do: z.literal('score'), right: z.number().int().min(0).max(20), of: z.number().int().min(1).max(20) }),
]);

/** One chapter was read, or its questions were answered. Neither touches the reviews. */
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const action = await body(request, Action);
  const { stories } = (await app()).store;
  stories.chapter(id);
  if (action.do === 'read') stories.setRead(id);
  else stories.setScore(id, { right: action.right, of: action.of });
});
