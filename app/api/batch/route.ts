import { z } from 'zod';
import { app } from '@/lib/app';
import { CardData, MAX_TERM } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  /** Goes on after the AI stopped answering. */
  z.object({ do: z.literal('start') }),
  /** Forgets the words that nobody works on yet. */
  z.object({ do: z.literal('stop') }),
  /** Looks for the photos that are missing. */
  z.object({ do: z.literal('photos') }),
  z.object({ do: z.literal('accept'), ids: z.array(z.string()).max(1000) }),
  z.object({ do: z.literal('retry'), id: z.string(), text: z.string().trim().min(1).max(MAX_TERM).optional(), sure: z.boolean().optional() }),
  /** Makes the card for the word that people say instead. */
  z.object({ do: z.literal('swap'), id: z.string() }),
  /** Undo of a removed card. */
  z.object({ do: z.literal('restore'), id: z.uuid(), data: CardData }),
]);

export const dynamic = 'force-dynamic';
export const GET = route(async () => (await app()).batch());
export const POST = route(async (request) => {
  const { store, maker, finder, batch } = await app();
  const action = await body(request, Action);
  if (action.do === 'accept') store.accept(action.ids);
  else if (action.do === 'restore') store.restore(action.id, action.data);
  else if (action.do === 'stop') store.dropQueued();
  else if (action.do === 'photos') finder.start(true);
  else {
    if (action.do === 'retry') store.retry(action.id, action.text, action.sure);
    else if (action.do === 'swap') store.swap(action.id);
    maker.start();
  }
  return batch();
});
