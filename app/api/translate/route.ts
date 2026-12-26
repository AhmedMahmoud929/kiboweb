import { z } from 'zod';
import { app } from '@/lib/app';
import { translate } from '@/lib/core/lookup';
import { body, route } from '@/lib/http';

/** Sentences are kept with the looked up words, as one without a word. */
const WHOLE = '';

/** What a sentence means. Asked for once; after that it comes from this computer. */
export const POST = route(async (request) => {
  const { sentence } = await body(request, z.object({ sentence: z.string().trim().min(1).max(600) }));
  const { store, deps } = app();
  const { learning, native } = store.settings();
  const kept = store.getLookup(native, WHOLE, sentence);
  if (kept) return { meaning: kept.meaning, native };
  const meaning = await translate(deps().ai, { learning, native }, sentence, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
  store.putLookup(native, WHOLE, sentence, WHOLE, meaning);
  return { meaning, native };
});
