import { z } from 'zod';
import { app } from '@/lib/app';
import { SETUP_STEPS } from '@/lib/contract';
import { body, route } from '@/lib/http';

export const POST = route(async (request) => app().store.setSetup((await body(request, z.object({ step: z.enum(SETUP_STEPS) }))).step));
