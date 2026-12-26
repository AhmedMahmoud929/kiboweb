import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('add'), ids: z.array(z.string()).min(1).max(500) }),
  z.object({ do: z.literal('leave'), id: z.string() }),
  z.object({ do: z.literal('remove'), id: z.string() }),
  z.object({ do: z.literal('restore'), id: z.string() }),
]);

export const POST = route(async (request) => {
  const { structures } = app().store;
  const action = await body(request, Action);
  if (action.do === 'add') return { added: structures.addToCards(action.ids) };
  if (action.do === 'leave') {
    structures.leaveReviews(action.id);
    return { added: 0 };
  }
  structures.setRemoved(action.id, action.do === 'remove');
  // One that came back may still have to be written.
  if (action.do === 'restore') app().structures.start();
  return { added: 0 };
});
