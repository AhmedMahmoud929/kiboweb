import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TERM } from '@/lib/contract';
import { body, route } from '@/lib/http';

const ids = z.array(z.string()).min(1).max(1000);
const Action = z.discriminatedUnion('do', [
  /** Makes cards for them. They leave the list. */
  z.object({ do: z.literal('make'), ids }),
  z.object({ do: z.literal('remove'), ids }),
  /** Undo of a removed one. */
  z.object({ do: z.literal('put'), notes: z.array(z.object({ text: z.string().trim().min(1).max(MAX_TERM), at: z.number() })).max(1000) }),
]);

export const POST = route(async (request) => {
  const { store, maker, batch } = await app();
  const action = await body(request, Action);
  if (action.do === 'put') store.notes.add(action.notes);
  else if (action.do === 'remove') store.notes.take(action.ids);
  else {
    // First the cards: a word must not get lost in between.
    store.enqueue(store.notes.list().filter((n) => action.ids.includes(n.id)));
    store.notes.take(action.ids);
    maker.start();
  }
  return batch();
});
