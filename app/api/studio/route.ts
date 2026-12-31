import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TEXT } from '@/lib/contract';
import { videoId } from '@/lib/core/cues';
import { AppError } from '@/lib/core/errors';
import { linesOfLyrics } from '@/lib/core/songs';
import { body, route } from '@/lib/http';

export const dynamic = 'force-dynamic';
const New = z.object({ title: z.string().trim().min(1).max(200), artist: z.string().trim().max(200), seconds: z.number().min(0).max(36_000), video: z.string().max(300).nullable(), lyrics: z.string().max(MAX_TEXT) });

export const GET = route(async () => (await app()).store.songs.list());
export const POST = route(async (request) => {
  const { video: link, lyrics, ...song } = await body(request, New);
  const video = link === null ? null : videoId(link);
  if (link !== null && !video) throw new AppError('bad_request', 'That isn’t a link to a YouTube video.');
  const lines = linesOfLyrics(lyrics);
  return { id: (await app()).store.songs.add({ ...song, video, lines: lines.length ? lines : null }) };
});
