import { z } from 'zod';
import { app } from '@/lib/app';
import { AppError } from '@/lib/core/errors';
import { isFrame } from '@/lib/core/frame';
import { markTerm, splitTask } from '@/lib/core/mark';
import { body, route, type Params } from '@/lib/http';

// What the learner can correct by hand. The word itself stays: another word is another card.
const Line = z.string().trim().min(1, 'can’t be empty').max(400);
const Edit = z.object({ short: Line, meaning: Line, example: Line, paused: z.boolean(), situations: z.array(z.object({ text: Line, answer: Line.optional() })).length(3) }).partial();

export const PATCH = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { store, pictures } = await app();
  const edit = await body(request, Edit);
  const { paused, ...text } = edit;
  if (paused !== undefined) store.pause(id, paused);
  if (!Object.keys(text).length) return { card: store.get(id) };
  const { data } = store.get(id);
  if (!data) throw new AppError('bad_request', 'this card is not made yet');
  const marked = (text: string, before: string) => {
    const result = markTerm(text, data.term, data.learning, before);
    if (!result) throw new AppError('bad_request', data.learning === 'en' && !isFrame(data.term) ? `Every example has to use “${data.term}”.` : `“${data.term}” wasn’t found in “${text}”. Put asterisks around it, like *this*.`);
    return result;
  };
  const card = store.setData(id, {
    ...data,
    ...(edit.short ? { short: { ...data.short, native: edit.short } } : {}),
    ...(edit.meaning ? { meaning: { ...data.meaning, native: edit.meaning } } : {}),
    ...(edit.example ? { example: marked(edit.example, data.example) } : {}),
    situations: data.situations.map((s, i) => {
      const changed = edit.situations?.[i];
      if (!changed) return s;
      const split = splitTask(changed.text);
      if (!split) throw new AppError('bad_request', 'A question needs two sentences: what it is about, then what to do.');
      const { emoji: _emoji, image: _image, ...rest } = s;
      // Another moment needs another picture.
      return { ...(split.ask === s.ask.native ? s : rest), ask: { ...s.ask, native: split.ask }, task: split.task, ...(changed.answer ? { answer: marked(changed.answer, s.answer) } : {}) };
    }),
  });
  pictures.start();
  return { card };
});
export const DELETE = route(async (_request, { params }: Params<'id'>) => (await app()).store.remove((await params).id));
