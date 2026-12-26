import { z } from 'zod';
import { app } from '@/lib/app';
import { StoryTaste } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('write'), sooner: z.boolean().optional() }),
  z.object({ do: z.literal('another') }),
  z.object({ do: z.literal('seen') }),
  z.object({ do: z.literal('taste'), taste: StoryTaste }),
]);
const provider = () => app().store.settings().jobs.write.provider;

export const GET = route(async () => app().stories.today(provider()));
export const POST = route(async (request) => {
  const { store, stories } = app();
  const action = await body(request, Action);
  if (action.do === 'write') return stories.write(provider(), action.sooner ?? false);
  if (action.do === 'another') return stories.another(provider());
  if (action.do === 'seen') store.stories.setSeen();
  else store.stories.saveTaste(action.taste);
  return stories.today(provider());
});
