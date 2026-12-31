import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_ANSWER, OWNED, PRACTICE } from '@/lib/contract';
import { checkPractice } from '@/lib/core/check';
import { AppError } from '@/lib/core/errors';
import { body, route, type Params } from '@/lib/http';

const Said = z.object({ step: z.enum(PRACTICE), index: z.number().int().min(0).max(2), answer: z.string().trim().min(1).max(MAX_ANSWER), /** The sample answer was read before. */ helped: z.boolean(), /** Spoken, not typed. */ aloud: z.boolean().optional() });

export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { step, index, answer, helped, aloud } = await body(request, Said);
  const { structures, game } = (await app()).store;
  const { lesson, right } = structures.get(id);
  if (!lesson) throw new AppError('bad_request', 'this structure is not ready yet');
  const result = await checkPractice((await app()).deps().ai, lesson, step, index, answer, aloud, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
  // Only sentences the learner made up count, and only when the structure is in them.
  const counts = step === 'say' && !helped && result.verdict === 'correct' && !result.otherWord;
  if (counts) game.count('sentences');
  const now = counts ? structures.said(id, result.better).right : right;
  // From the moment it is owned, the reviews keep it.
  return { result, right: now, joined: right < OWNED && now >= OWNED && structures.joinReviews(id) };
});
