import { z } from 'zod';
import { app } from '@/lib/app';
import { Settings } from '@/lib/contract';
import { body, route } from '@/lib/http';

export const PATCH = route(async (request) => ({ settings: (await app()).store.saveSettings(await body(request, z.object(Settings.shape).partial())) }));
