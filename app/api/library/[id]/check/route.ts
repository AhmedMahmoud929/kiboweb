import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_ANSWER } from '@/lib/contract';
import { checkTalk } from '@/lib/core/check';
import { AppError } from '@/lib/core/errors';
import { body, route, type Params } from '@/lib/http';

export const POST = route(async (request, { params }: Params<'id'>) => {
  const { answer } = await body(request, z.object({ answer: z.string().trim().min(1).max(MAX_ANSWER) }));
  const { store, deps } = await app();
  const { quiz } = store.episodes.get((await params).id);
  if (!quiz) throw new AppError('bad_request', 'this episode has no questions yet');
  const { learning, native, level } = store.settings();
  return checkTalk(deps().ai, { learning, native, level }, quiz.talk, answer, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
});
