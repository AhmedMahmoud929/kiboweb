import { Fragment, type ReactNode } from 'react';
import { Links, Nav } from '@/components/nav';
import { app } from '@/lib/app';
import { dayNumber } from '@/lib/days';
import { needSetup } from '@/lib/setup';

export default function Layout({ children }: { children: ReactNode }) {
  needSetup();
  const { stories, game, profiles, settings } = app().store;
  const { count, frozen, stateOf } = game.streak();
  return (
    <>
      <Nav profiles={profiles.list()} streak={{ count, frozen: frozen > 0, done: stateOf(dayNumber(Date.now())) === 'studied' }} />
      <div className="beside">
        <Links stories={stories.chosen() !== null} />
        {/* Another language is another set of pages. */}
        <div className="page"><Fragment key={settings().learning}>{children}</Fragment></div>
      </div>
    </>
  );
}
