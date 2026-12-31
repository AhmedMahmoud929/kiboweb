import { z } from 'zod';
import { app } from '@/lib/app';
import { videoId } from '@/lib/core/cues';
import { AppError } from '@/lib/core/errors';
import { body, route } from '@/lib/http';
import { fetchCaptions } from '@/lib/youtube';

/** Gets the captions of a YouTube video, before anything is saved. */
export const POST = route(async (request) => {
  const id = videoId((await body(request, z.object({ url: z.string().max(2000) }))).url);
  if (!id) throw new AppError('bad_request', 'This is not a link to a YouTube video.');
  return fetchCaptions(id, (await app()).store.settings().learning);
});
