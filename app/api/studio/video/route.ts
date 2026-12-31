import { z } from 'zod';
import { app } from '@/lib/app';
import { videoId } from '@/lib/core/cues';
import { AppError } from '@/lib/core/errors';
import { body, route } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  const id = videoId((await body(request, z.object({ link: z.string().max(300) }))).link);
  if (!id) throw new AppError('bad_request', 'That isn’t a link to a YouTube video.');
  return (await app()).studio.video(id);
});
