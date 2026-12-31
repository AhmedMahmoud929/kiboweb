import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route, type Params } from '@/lib/http';

export const POST = route(async (request, { params }: Params<'id'>) => {
  const { meaning } = await body(request, z.object({ meaning: z.string().trim().min(1).max(200) }));
  return (await app()).talks.how(meaning, (await params).id, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
});
