'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { shortDate } from '@/lib/client/format';
import { BADGES, MEASURES } from '@/lib/core/goals';
import type { BadgeNow } from '@/lib/game-store';
import { Bar } from '../common';
import { BadgeArt } from './badge';
import { FOR, KIND, leftFor } from './words';

const withInfo = (badges: BadgeNow[]) => BADGES.flatMap((info) => {
  const badge = badges.find((b) => b.id === info.id);
  return badge ? [{ ...info, ...badge }] : [];
});

/** The ones closest to being earned, one of a kind. */
const nextOf = (badges: ReturnType<typeof withInfo>) => {
  const open = badges.filter((b) => b.day === null);
  return open.filter((b, i) => open.findIndex((o) => o.of === b.of) === i).sort((a, b) => b.now / b.need - a.now / a.need);
};

/** How many of the next ones stand beside the earned ones. */
const NEXT = 5;

const Shelf = ({ badges }: { badges: ReturnType<typeof withInfo> }) => (
  <ul className="badges">
    {badges.map((b) => (
      <li key={b.id} className={b.day !== null ? undefined : 'not-yet'}>
        <BadgeArt id={b.id} earned={b.day !== null} />
        <strong>{b.name}</strong>
        <span>{FOR[b.of](b.need)}</span>
        {b.day !== null ? <span className="when">{shortDate(b.day)}</span> : <><Bar label={`${b.name}, ${FOR[b.of](b.need)}`} value={b.now} max={b.need} /><span className="when">{leftFor(b.of, b.need - b.now)}</span></>}
      </li>
    ))}
  </ul>
);

/** The earned ones, the last one first, and those that come next. All of them stand together by what they are for. */
export function Badges({ badges }: { badges: BadgeNow[] }) {
  const [all, setAll] = useState(false);
  const known = withInfo(badges);
  const earned = known.filter((b) => b.day !== null).sort((a, b) => Number(b.day) - Number(a.day));
  const next = nextOf(known).slice(0, NEXT);
  const more = earned.length + next.length < known.length;
  return (
    <>
      {all ? MEASURES.map((of) => <div key={of} className="badge-kind row"><h3>{KIND[of]}</h3><Shelf badges={known.filter((b) => b.of === of)} /></div>) : (
        <>
          {earned.length > 0 && <Shelf badges={earned} />}
          {next.length > 0 && <div className="badge-kind"><h3>Next</h3><Shelf badges={next} /></div>}
        </>
      )}
      {more && <Button type="button" variant="secondary" className="all-badges" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${known.length}`}</Button>}
    </>
  );
}

export function NextBadges({ badges }: { badges: BadgeNow[] }) {
  const next = nextOf(withInfo(badges)).slice(0, 3);
  if (!next.length) return <section><h2>Badges</h2><p className="sm muted">You earned every badge there is. <Link href="/progress#badges">See them</Link></p></section>;
  return (
    <section>
      <h2>Next badges</h2>
      <ul className="next-badges">
        {next.map((b) => (
          <li key={b.id}>
            <BadgeArt id={b.id} earned={false} />
            <div><p><strong>{b.name}</strong> <span className="muted">{FOR[b.of](b.need)}</span></p><Bar label={b.name} value={b.now} max={b.need} /></div>
            <span className="sm muted num">{leftFor(b.of, b.need - b.now)}</span>
          </li>
        ))}
      </ul>
      <p className="sm"><Link href="/progress#badges">All badges</Link></p>
    </section>
  );
}
