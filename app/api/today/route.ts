import { app } from '@/lib/app';
import { route } from '@/lib/http';
import { nextStep } from '@/lib/next-step';

export const dynamic = 'force-dynamic';
/** What the end of a session shows. */
export const GET = route(async () => {
  const { store, stories } = app();
  return { streak: store.game.streak().count, goals: store.game.goals(), tomorrow: store.counts().tomorrow, next: nextStep(store, stories, { fresh: true }) };
});
