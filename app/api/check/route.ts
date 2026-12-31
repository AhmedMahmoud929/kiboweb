import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_ANSWER } from '@/lib/contract';
import { checkAnswer } from '@/lib/core/check';
import { AppError } from '@/lib/core/errors';
import { body, route } from '@/lib/http';

const Check = z.object({ cardId: z.string(), situation: z.number().int().min(0).max(2), answer: z.string().trim().min(1).max(MAX_ANSWER), /** Spoken, not typed. */ aloud: z.boolean().optional() });

export const POST = route(async (request) => {
  const { cardId, situation, answer, aloud } = await body(request, Check);
  const { data } = (await app()).store.get(cardId);
  if (!data) throw new AppError('bad_request', 'this card is not made yet');
  return checkAnswer((await app()).deps().ai, data, situation, answer, aloud, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
});
