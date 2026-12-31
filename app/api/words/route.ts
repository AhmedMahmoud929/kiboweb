import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_CONTEXT, MAX_TERM, MAX_WORDS } from '@/lib/contract';
import { parseWords } from '@/lib/core/answers';
import { AppError } from '@/lib/core/errors';
import { body, route } from '@/lib/http';

// Either pasted text with one word a line, or one word with the sentence it was met in.
const Add = z.union([
  z.object({ text: z.string().min(1).max(20_000) }),
  z.object({ word: z.string().trim().min(1).max(MAX_TERM), context: z.string().trim().max(MAX_CONTEXT).optional(), episode: z.string().max(40).optional() }),
]);

export const POST = route(async (request) => {
  const input = await body(request, Add);
  const items = 'text' in input ? parseWords(input.text).map((text) => ({ text })) : [{ text: input.word, context: input.context, episode: input.episode }];
  if (items.length > MAX_WORDS) throw new AppError('bad_request', `At most ${MAX_WORDS} words at once.`);
  const added = (await app()).store.enqueue(items);
  (await app()).maker.start();
  return { added };
});
