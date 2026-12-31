import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route } from '@/lib/http';

export const dynamic = 'force-dynamic';
const Ask = z.object({ title: z.string().trim().min(1).max(200), artist: z.string().trim().max(200), seconds: z.number().min(0).nullable() });

export const POST = route(async (request) => (await app()).studio.lyrics(await body(request, Ask)));
