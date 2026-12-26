import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_CONTEXT, MAX_TERM } from '@/lib/contract';
import { lookUp } from '@/lib/core/lookup';
import { normaliseInput } from '@/lib/core/term';
import { body, route } from '@/lib/http';

/** The meaning of a tapped word in its sentence, and whether the learner already has it. */
export const POST = route(async (request) => {
  const input = await body(request, z.object({ word: z.string().trim().min(1).max(MAX_TERM), sentence: z.string().trim().max(600) }));
  const { store, deps } = app();
  const { learning, native } = store.settings();
  const word = normaliseInput(input.word);
  const sentence = input.sentence.slice(0, MAX_CONTEXT);
  const mine = (text: string) => {
    const card = store.find(text);
    return card && { term: card.data?.term ?? text, meaning: card.data?.short.native ?? '', native: card.data?.native ?? native, state: card.status === 'active' ? 'saved' as const : 'waiting' as const, id: card.id };
  };
  const saved = mine(word);
  if (saved) return saved;
  let looked = store.getLookup(native, word, sentence);
  if (!looked) {
    looked = await lookUp(deps().ai, { learning, native }, word, sentence, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
    store.putLookup(native, word, sentence, looked.term, looked.meaning);
  }
  return mine(looked.term) ?? { ...looked, native, state: 'new' as const, id: null };
});
