import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_TEXT, MIN_TEXT_WORDS, YouTubeVideo } from '@/lib/contract';
import { AppError } from '@/lib/core/errors';
import { cleanTranscript } from '@/lib/core/transcript';
import { body, route } from '@/lib/http';
import { belongs } from '@/lib/youtube';

/** Takes a text or a transcript, with the video it comes from; its structures are found in the background. */
export const POST = route(async (request) => {
  // Times and tags are taken out first, so a subtitle file can be longer than its text.
  const { text: given, video } = await body(request, z.object({ text: z.string().max(MAX_TEXT * 5), video: YouTubeVideo.optional() }));
  const text = cleanTranscript(given);
  if (text.length > MAX_TEXT) throw new AppError('bad_request', 'This text is too long. Paste about half an hour of talking at most.');
  if (text.split(/\s+/).length < MIN_TEXT_WORDS) throw new AppError('bad_request', 'This text is too short. Paste at least a few sentences.');
  const id = (await app()).store.structures.addText(text, video && (belongs(video.cues, text) ? video : { ...video, cues: [] }));
  (await app()).structures.start();
  return { id };
});
