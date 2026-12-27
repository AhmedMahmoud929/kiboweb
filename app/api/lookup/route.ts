import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_CONTEXT, MAX_TERM } from '@/lib/contract';
import { lookUp } from '@/lib/core/lookup';
import { normaliseInput } from '@/lib/core/term';
import { body, route } from '@/lib/http';

/** The meaning of a tapped word in its sentence, and whether the learner already has it. `own` asks for the learner's own language. */
export const POST = route(async (request) => {
  const input = await body(request, z.object({ word: z.string().trim().min(1).max(MAX_TERM), sentence: z.string().trim().max(600), own: z.boolean().default(false) }));
  const { store, deps } = app();
  const { learning, home, level, ...settings } = store.settings();
  const native = input.own ? home : settings.native;
  const word = normaliseInput(input.word);
  const sentence = input.sentence.slice(0, MAX_CONTEXT);
  const mine = (text: string) => {
    const card = store.find(text);
    if (!card) return null;
    const { data } = card;
    // A card made without the learner's own language doesn't have it to show.
    const told = !data || data.native === native ? { meaning: data?.short.native ?? '', native } : data.home?.native === native ? { meaning: data.home.short, native } : input.own ? null : { meaning: data.short.native, native: data.native };
    // Facts and part of speech live on the card. A lookup of a new word has neither.
    return told && { term: data?.term ?? text, ...told, state: card.status === 'active' ? 'saved' as const : 'waiting' as const, id: card.id, pos: data?.pos ?? null, facts: data?.facts ?? null };
  };
  const saved = mine(word);
  if (saved) return saved;
  let looked = store.getLookup(native, word, sentence);
  if (!looked) {
    looked = await lookUp(deps().ai, { learning, native }, level, word, sentence, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
    store.putLookup(native, word, sentence, looked.term, looked.meaning);
  }
  return mine(looked.term) ?? { ...looked, native, state: 'new' as const, id: null };
});
