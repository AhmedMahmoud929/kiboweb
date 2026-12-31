import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TEXT } from '@/lib/contract';
import { AppError } from '@/lib/core/errors';
import { linesOfLyrics } from '@/lib/core/songs';
import { body, route, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';
const Name = z.object({ title: z.string().trim().min(1).max(200), artist: z.string().trim().max(200) });
const Action = z.discriminatedUnion('do', [
  z.object({ do: z.literal('at'), at: z.number().min(0).max(36_000) }),
  z.object({ do: z.literal('long'), seconds: z.number().min(1).max(36_000) }),
  z.object({ do: z.literal('shift'), shift: z.number().min(-120).max(120) }),
  z.object({ do: z.literal('stars'), stars: z.array(z.number().int().min(0).max(5000)).max(500) }),
  z.object({ do: z.literal('lyrics'), lyrics: z.string().max(MAX_TEXT), name: Name.optional() }),
  Name.extend({ do: z.literal('name') }),
  z.object({ do: z.literal('cover'), release: z.uuid(), group: z.uuid() }),
  z.object({ do: z.enum(['structures', 'shadowed', 'find-cover']) }),
]);

export const GET = route(async (_request, { params }: Params<'id'>) => (await app()).studio.state((await params).id));
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const action = await body(request, Action);
  const { store: { songs, game }, studio, structures } = await app();
  songs.get(id);
  switch (action.do) {
    case 'at': return songs.setAt(id, action.at);
    case 'long': return songs.setSeconds(id, action.seconds);
    case 'shift': return songs.setShift(id, action.shift);
    case 'stars': return songs.setStars(id, action.stars);
    case 'name': return studio.rename(id, action.title, action.artist);
    case 'shadowed': return game.count('shadowed');
    case 'find-cover': return { cover: await studio.findCover(id) };
    case 'cover': return { cover: await studio.useCover(id, action) };
    case 'lyrics': {
      const lines = linesOfLyrics(action.lyrics);
      if (!lines.length) throw new AppError('bad_request', 'There are no lyrics in this text.');
      songs.setLines(id, lines);
      if (action.name) studio.rename(id, action.name.title, action.name.artist);
      return studio.state(id);
    }
    case 'structures': {
      const text = studio.toStructures(id);
      structures.start();
      return { id: text };
    }
  }
});
export const DELETE = route(async (_request, { params }: Params<'id'>) => (await app()).studio.remove((await params).id));
