import { z } from 'zod';
import { app } from '@/lib/app';
import { CEFR, Settings } from '@/lib/contract';
import { body, route } from '@/lib/http';
import { LEARNING } from '@/lib/languages';

export const dynamic = 'force-dynamic';
const learning = z.enum(LEARNING);
const Own = z.object(Settings.shape).pick({ native: true, home: true, level: true, goal: true, goalHours: true });
/** The goal is a level above the one now. */
const climbs = ({ level, goal }: { level: Settings['level']; goal: Settings['goal'] }) => CEFR.indexOf(goal) > CEFR.indexOf(level);
const New = Own.extend({ learning }).refine(climbs, 'the goal has to be above the level');
const Change = Own.extend({ learning }).refine(climbs, 'the goal has to be above the level');

const list = async () => (await app()).store.profiles.list();
export const GET = route(async () => list());
export const POST = route(async (request) => {
  const ask = await body(request, z.union([New, z.object({ do: z.literal('back') })]));
  if ('do' in ask) (await app()).languages.bringBack();
  else {
    const { learning: added, ...own } = ask;
    (await app()).store.profiles.create(added, own);
  }
  return list();
});
export const PATCH = route(async (request) => {
  const { learning: changed, ...own } = await body(request, Change);
  (await app()).store.profiles.edit(changed, own);
  return list();
});
export const DELETE = route(async (request) => {
  (await app()).languages.remove((await body(request, z.object({ learning }))).learning);
  return list();
});
