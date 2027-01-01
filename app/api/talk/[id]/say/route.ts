import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_LINE } from '@/lib/contract';
import { body, route, type Params } from '@/lib/http';

const Line = z.object({ at: z.number().int().min(1), text: z.string().trim().min(1).max(MAX_LINE), aloud: z.boolean(), raw: z.string().trim().min(1).max(2 * MAX_LINE).optional() });

export const POST = route(async (request, { params }: Params<'id'>) => {
  const line = await body(request, Line);
  return (await app()).talks.say((await params).id, line, AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]));
});
