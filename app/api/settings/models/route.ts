import { z } from 'zod';
import { app } from '@/lib/app';
import { PROVIDERS } from '@/lib/contract';
import { route } from '@/lib/http';

export const dynamic = 'force-dynamic';
export const GET = route(async (request) => (await app()).models(z.enum(PROVIDERS).catch('claude-code').parse(new URL(request.url).searchParams.get('provider'))));
