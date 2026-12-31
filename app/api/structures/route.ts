import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TERM } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('meet'), frame: z.string().min(3).max(MAX_TERM).includes('['), line: z.string().trim().min(1).max(400), gloss: z.string().min(1).max(80) }),
  z.object({ do: z.literal('add'), ids: z.array(z.string()).min(1).max(500) }),
  z.object({ do: z.literal('leave'), id: z.string() }),
  z.object({ do: z.literal('remove'), id: z.string() }),
  z.object({ do: z.literal('restore'), id: z.string() }),
]);

export const POST = route(async (request) => {
  const { structures } = (await app()).store;
  const action = await body(request, Action);
  if (action.do === 'meet') {
    const { do: _, ...met } = action;
    const id = structures.addMet(met, (await app()).store.settings().level);
    (await app()).structures.start();
    return { id };
  }
  if (action.do === 'add') return { added: structures.addToCards(action.ids) };
  if (action.do === 'leave') {
    structures.leaveReviews(action.id);
    return { added: 0 };
  }
  structures.setRemoved(action.id, action.do === 'remove');
  // One that came back may still have to be written.
  if (action.do === 'restore') (await app()).structures.start();
  return { added: 0 };
});
