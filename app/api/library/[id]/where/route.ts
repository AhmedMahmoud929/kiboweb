import { z } from 'zod';
import { app } from '@/lib/app';
import { AppError } from '@/lib/core/errors';
import { findAnswer } from '@/lib/core/quiz';
import { body, route, type Params } from '@/lib/http';

const Question = z.union([z.number().int().min(0).max(9), z.literal('order')]);

/** Where the episode answers one of its questions. It is looked for once; after that it comes from this computer. */
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { question } = await body(request, z.object({ question: Question }));
  const { store, deps } = await app();
  const { quiz, lines } = store.episodes.get(id);
  if (!quiz || !lines) throw new AppError('bad_request', 'this episode has no questions yet');
  const kept = quiz.where?.[question];
  if (kept?.spots.every((s) => s.last < lines.length)) return kept;
  const choice = question === 'order' ? null : quiz.choices[question];
  if (choice === undefined) throw new AppError('bad_request', 'this episode has no such question');
  const { learning, native, level } = store.settings();
  const found = await findAnswer(deps().ai, {
    lines, learning, native, level,
    question: choice ? choice.ask : 'In which order do these things come up?', answers: choice ? [choice.options[choice.right] ?? ''] : quiz.events,
  }, AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]));
  // Another question may have been answered in the meantime.
  const now = store.episodes.get(id).quiz;
  if (now) store.episodes.setQuiz(id, { ...now, where: { ...now.where, [question]: found } });
  return found;
});
