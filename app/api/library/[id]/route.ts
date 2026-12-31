import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TEXT, MIN_TEXT_WORDS } from '@/lib/contract';
import { readTimes } from '@/lib/core/cues';
import { linesOf, linesOfText } from '@/lib/core/episodes';
import { AppError } from '@/lib/core/errors';
import { body, route, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';
const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('at'), at: z.number().min(0).max(36_000) }),
  z.object({ do: z.enum(['watched', 'ask', 'again', 'structures']) }),
  z.object({ do: z.literal('shadowed'), line: z.number().int().min(0).max(5000) }),
  z.object({ do: z.enum(['mark-finished', 'mark-shadowed']), on: z.boolean() }),
  z.object({ do: z.literal('save'), saved: z.boolean() }),
  z.object({ do: z.literal('stars'), stars: z.array(z.number().int().min(0).max(5000)).max(500) }),
  z.object({ do: z.literal('paste'), text: z.string().max(MAX_TEXT * 5) }),
  z.object({ do: z.literal('score'), right: z.number().int().min(0).max(20), of: z.number().int().min(1).max(20) }),
]);
const state = async (id: string) => (await app()).library.episode(id, (await app()).store.settings().jobs.write.provider);

export const GET = route(async (_request, { params }: Params<'id'>) => state((await params).id));
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const action = await body(request, Action);
  const { store, library, structures } = await app();
  const { episodes } = store;
  episodes.get(id);
  switch (action.do) {
    case 'at': return episodes.setAt(id, action.at);
    case 'watched': return episodes.setWatched(id);
    case 'score': return episodes.setScore(id, { right: action.right, of: action.of });
    case 'shadowed': episodes.addShadowed(id, action.line); return store.game.count('shadowed');
    case 'mark-finished': return episodes.setFinished(id, action.on);
    case 'mark-shadowed': return episodes.setShadowed(id, action.on);
    case 'save': return episodes.setSaved(id, action.saved);
    case 'stars': return episodes.setStars(id, action.stars);
    case 'ask': library.ask(id); return state(id);
    case 'again': library.again(id); return state(id);
    case 'structures': {
      const text = library.toStructures(id);
      structures.start();
      return { id: text };
    }
    case 'paste': {
      const timed = linesOf(readTimes(action.text));
      const lines = timed.length ? timed : linesOfText(action.text);
      if (lines.reduce((n, l) => n + l.text.split(' ').length, 0) < MIN_TEXT_WORDS) throw new AppError('bad_request', 'This text is too short. Paste the whole transcript.');
      episodes.setLines(id, lines);
      return state(id);
    }
  }
});
