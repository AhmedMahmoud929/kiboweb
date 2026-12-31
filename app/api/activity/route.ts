import { z } from 'zod';
import { app } from '@/lib/app';
import { ACTIVITIES } from '@/lib/contract';
import { body, route } from '@/lib/http';

const Minutes = z.number().int().min(1).max(720);
const Entry = z.union([z.object({ tick: z.number().min(1).max(60), library: z.boolean().optional() }), z.object({ kind: z.enum(ACTIVITIES), minutes: Minutes, yesterday: z.boolean().optional() })]);

export const dynamic = 'force-dynamic';
export const GET = route(async () => (await app()).store.studyToday());
export const POST = route(async (request) => {
  const entry = await body(request, Entry);
  if ('tick' in entry) {
    (await app()).store.tick(entry.tick, entry.library ? 'library' : 'site');
    return (await app()).store.studyToday();
  }
  return { id: (await app()).store.log(entry.kind, entry.minutes, entry.yesterday) };
});
export const PATCH = route(async (request) => {
  const { id, minutes } = await body(request, z.object({ id: z.number().int(), minutes: Minutes }));
  (await app()).store.changeLog(id, minutes);
});
export const DELETE = route(async (request) => (await app()).store.unlog((await body(request, z.object({ id: z.number().int() }))).id));
