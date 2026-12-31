import { z } from 'zod';
import { app } from '@/lib/app';
import { MAX_PIECE } from '@/lib/contract';
import { body, route, type Params } from '@/lib/http';

const End = z.object({ text: z.string().trim().min(1).max(MAX_PIECE).nullable(), seconds: z.number().int().min(0).max(3600), check: z.boolean(), aloud: z.boolean() });

export const POST = route(async (request, { params }: Params<'id'>) => {
  const end = await body(request, End);
  return (await app()).talks.finish((await params).id, end, AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]));
});
