import { Fragment, type ReactNode } from 'react';
import { Nav } from '@/components/nav';
import { app } from '@/lib/app';
import { dayNumber } from '@/lib/days';
import { needSetup } from '@/lib/setup';

export default function Layout({ children }: { children: ReactNode }) {
  needSetup();
  const { stories, game, profiles, settings } = app().store;
  const { count, frozen, stateOf } = game.streak();
  return <><Nav profiles={profiles.list()} stories={stories.chosen() !== null} streak={{ count, frozen: frozen > 0, done: stateOf(dayNumber(Date.now())) === 'studied' }} />{/* Another language is another set of pages. */}<Fragment key={settings().learning}>{children}</Fragment></>;
}
