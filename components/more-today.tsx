'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { MORE, type Cards } from '@/lib/core/limits';
import { useShell } from './shell';

const cards = ({ reviews, new: fresh }: Cards) => [reviews && count(reviews, 'review'), fresh && count(fresh, 'new word')].filter(Boolean).join(' and ');
/** What the daily limits leave for another day, as a sentence, or nothing. */
export const heldText = (held: Cards) => { const n = held.reviews + held.new; return n ? `${cards(held)} ${n === 1 ? 'waits' : 'wait'} for another day.` : ''; };

/** Adds a few of the waiting cards to today and starts them. Late reviews go first. */
export function MoreToday({ held, ghost }: { held: Cards; ghost?: boolean }) {
  const { toast } = useShell();
  const [busy, setBusy] = useState(false);
  const kind = held.reviews ? 'reviews' : 'new';
  const n = Math.min(held[kind], MORE[kind]);
  const start = () => {
    setBusy(true);
    // The review page may be the one that is open, so it is loaded again.
    api('POST', 'today', { more: kind }).then(() => window.location.assign('/review'), (e: unknown) => { toast(messageOf(e)); setBusy(false); });
  };
  return <Button type="button" variant={ghost ? 'ghost' : 'secondary'} size="lg" disabled={busy} aria-busy={busy || undefined} onClick={start}>{count(n, kind === 'new' ? 'more new word' : 'more review')}</Button>;
}
