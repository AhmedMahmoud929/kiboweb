'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { Batch, BatchCard } from '@/lib/contract';
import { headword } from '@/lib/core/term';
import { problemOf } from '@/lib/providers';
import { nameOf } from '../add/failed';
import { labelOf } from '../add/making';
import { own } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { FactBadge } from './fact-badge';

/** More than this would push the learner's words off the screen. */
const SHOWN = 4;
const rank = (c: BatchCard) => (c.status === 'draft' ? 0 : c.status === 'failed' ? 1 : 2);

/** Words that were added and are not among the learner's words yet: ready to check, in trouble, or still being made. */
export function Waiting({ cards, searched }: { cards: BatchCard[]; /** The learner looks for a word, and these are the ones that match. */ searched: boolean }) {
  const { batch: { stopped }, setBatch, refreshBatch, toast } = useShell();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!cards.length) return null;
  const ready = cards.filter((c) => c.status === 'draft');
  const sorted = cards.toSorted((a, b) => rank(a) - rank(b));
  const shown = all || searched ? sorted : sorted.slice(0, SHOWN);
  const add = async (chosen: BatchCard[]) => {
    if (busy) return;
    setBusy(true);
    try {
      setBatch(await api<Batch>('POST', 'batch', { do: 'accept', ids: chosen.map((c) => c.id) }));
      const [only] = chosen;
      toast(chosen.length === 1 && only ? `“${nameOf(only)}” is in your words now.` : `${count(chosen.length, 'word')} joined your words.`);
      // The list below comes from the server.
      router.refresh();
    } catch (e) {
      toast(messageOf(e));
      refreshBatch();
    }
    setBusy(false);
  };
  const failed = cards.filter((c) => c.status === 'failed').length;
  const making = cards.length - ready.length - failed;
  const need = (n: number, what: string) => `${count(n, 'word')} ${n === 1 ? 'needs' : 'need'} ${what}`;
  const title = ready.length ? need(ready.length, 'your check') : failed ? need(failed, 'a look') : `Making ${count(making, 'card')}`;
  // What the title leaves out.
  const rest = [ready.length > 0 && failed > 0 && `${need(failed, 'a look')}.`, ready.length + failed > 0 && making > 0 && `${count(making, 'card')} still being made.`].filter(Boolean).join(' ');
  const trouble = stopped && problemOf(stopped.reason, stopped.provider);
  return (
    <section className="waiting" aria-labelledby="waiting">
      <div className="wait-top">
        <div><h2 id="waiting">{title}</h2><p className="sm muted">{ready.length ? ready.length === 1 ? 'It joins your words after that.' : 'They join your words after that.' : failed ? failed === 1 ? 'No card was made for it yet.' : 'No card was made for them yet.' : trouble ? `${trouble.title}. The cards that are left wait.` : 'Your check comes when they are ready.'}{rest && ` ${rest}`}</p></div>
        {ready.length > 1 && <Button type="button" variant="ghost" disabled={busy} onClick={() => add(ready)}>Add all {ready.length}</Button>}
        {ready.length > 0 ? <Link className={buttonVariants()} href="/add/check">{ready.length === 1 ? 'Check card' : 'Check cards'}</Link>
          : trouble && !failed && <Link className={buttonVariants({ variant: 'secondary' })} href="/add/progress">See the cards</Link>}
      </div>
      <ul className="rows">
        {shown.map((c) => {
          const photo = c.data?.image?.url ?? c.photo;
          const name = c.data ? headword(c.data.term, c.data.facts?.type ?? c.data.pos, c.learning) : c.input;
          return (
            <li key={c.id}>
              {photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <span className="no" />}
              <span className="titled">
                <b lang={c.learning}>{name}</b>
                {c.data?.facts && <span className="tags"><FactBadge by="type" value={c.data.facts.type} /><FactBadge by="cefr" value={c.data.facts.cefr} /><FactBadge by="topic" value={c.data.facts.topic} /></span>}
              </span>
              {c.data && c.status === 'draft' ? <span className="own m" {...own(c.data.native)}>{c.data.short.native}</span> : <span />}
              <span className="does">
                {c.status === 'draft' ? <Button type="button" variant="secondary" disabled={busy} aria-label={`Add ${name}`} onClick={() => add([c])}><Icon name="plus" />Add</Button>
                  : c.status === 'failed' ? <><Badge className="is-due"><Icon name="alert" />{c.error === 'duplicate' ? 'You have it already' : 'Needs a look'}</Badge><Link className={buttonVariants({ variant: 'secondary' })} href="/add/check" aria-label={`Fix ${name}`}>Fix</Link></>
                  : <span className="sm muted making">{!stopped && c.status === 'making' && <span className="spin" />}{labelOf(c)}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {shown.length < cards.length && <Button type="button" variant="ghost" className="-ml-3.5 mt-1" onClick={() => setAll(true)}><Icon name="down" />{cards.length - shown.length} more</Button>}
    </section>
  );
}
