import { z } from 'zod';
import { app } from '@/lib/app';
import { translateLines } from '@/lib/core/lookup';
import { body, route } from '@/lib/http';

/** Kept in the same place as sentences that were translated one at a time. */
const WHOLE = '';

/** What several lines mean, in the learner's own language. Only what isn't on this computer yet is asked for. */
export const POST = route(async (request) => {
  const { lines } = await body(request, z.object({ lines: z.array(z.string().trim().min(1).max(600)).min(1).max(30) }));
  const { store, deps } = await app();
  const { learning, home: native, level } = store.settings();
  const known = new Map(lines.map((line) => [line, store.getLookup(native, WHOLE, line)?.meaning]));
  const missing = [...known].flatMap(([line, meaning]) => (meaning ? [] : [line]));
  if (missing.length) {
    const said = await translateLines(deps().ai, { learning, native }, level, missing, AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]));
    missing.forEach((line, i) => { store.putLookup(native, WHOLE, line, WHOLE, said[i]!); known.set(line, said[i]!); });
  }
  return { native, meanings: lines.map((line) => known.get(line)!) };
});
