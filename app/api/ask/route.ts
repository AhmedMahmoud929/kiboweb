import { z } from 'zod';
import { app } from '@/lib/app';
import { ASK_MEMORY, AskTurn, CheckResult, MAX_ANSWER, MAX_QUESTION } from '@/lib/contract';
import { AppError } from '@/lib/core/errors';
import { askTutor } from '@/lib/core/tutor';
import { body, route } from '@/lib/http';

const Asked = z.object({
  cardId: z.string(), situation: z.number().int().min(0).max(2), hidden: z.boolean(), over: z.boolean(),
  answer: z.string().max(MAX_ANSWER), result: CheckResult.nullable(),
  before: z.array(AskTurn).max(ASK_MEMORY), question: z.string().trim().min(1).max(MAX_QUESTION),
});

/** A question about the card that is being reviewed. Nothing of the chat is kept here. */
export const POST = route(async (request) => {
  const { cardId, before, question, ...moment } = await body(request, Asked);
  const { data } = (await app()).store.get(cardId);
  if (!data) throw new AppError('bad_request', 'this card is not made yet');
  return askTutor((await app()).deps().ai, data, moment, before, question, AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]));
});
