'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { Batch, BatchCard } from '@/lib/contract';
import { problemOf } from '@/lib/providers';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { Bar, Key, Trouble } from '../common';
import { FindPhotos } from '../find-photos';
import { Failed, nameOf, RemoveAll, useBringBack } from './failed';

export const labelOf = (c: BatchCard): string => {
  if (c.status === 'draft') return c.stage === 'photo' ? 'Finding a photo' : 'Ready';
  return c.status === 'queued' ? 'Waiting' : c.stage === 'read' ? 'Reading the word' : c.stage === 'photo' ? 'Choosing a photo' : 'Writing the card';
};
const left = (seconds: number | null) => (seconds === null ? '' : seconds < 55 ? ` About ${Math.ceil(seconds / 10) * 10} seconds left.` : ` About ${count(Math.round(seconds / 60) || 1, 'minute')} left.`);

export function Making() {
  const router = useRouter();
  const { batch: { cards, stopped, secondsLeft }, setBatch, refreshBatch } = useShell();
  useEffect(refreshBatch, [refreshBatch]);
  const ready = cards.filter((c) => c.status === 'draft').length;
  const failed = cards.filter((c) => c.status === 'failed').length;
  const all = cards.length;
  const finished = ready + failed === all;
  const queued = cards.filter((c) => c.status === 'queued');
  const bringBack = useBringBack();
  const stop = async () => {
    setBatch(await api<Batch>('POST', 'batch', { do: 'stop' }));
    bringBack(`${count(queued.length, 'word')} won’t be made`, queued.map((c) => c.input));
  };
  const check = () => router.push('/add/check');
  const again = async () => setBatch(await api<Batch>('POST', 'batch', { do: 'start' }));
  useKeys({ Enter: stopped ? again : finished && ready > 0 && check });

  // The buttons have keys: a focused button that turns into a disabled one would swallow Enter.
  if (!all) return <main className="wrap"><div className="empty"><h1>No cards are being made</h1><p className="muted">Paste a few words and their cards are made for you.</p><Link className={buttonVariants()} href="/add"><Icon name="plus" />Add words</Link></div></main>;
  const needLook = `${failed === 1 ? '1 word needs' : `${failed} words need`} a look`;
  const look = !ready ? 'Choose what to do with each one.' : failed ? `${needLook}.` : 'Check them before they join your words.';
  return (
    <main className="wrap">
      <div className="narrow">
        <h1>{stopped ? `${ready} of ${count(all, 'card')} ${ready === 1 ? 'is' : 'are'} ready` : finished ? (!ready ? needLook : ready === 1 ? '1 card is ready' : `${ready} cards are ready`) : `Making ${count(all, 'card')}`}</h1>
        <p className="lead muted" role="status">{stopped ? 'The rest are waiting.' : finished ? look : `${ready + failed} of ${all} done${failed ? `: ${ready} ready, ${failed} ${failed === 1 ? 'needs' : 'need'} a look` : ''}.${left(secondsLeft)}`}</p>
        {finished && !ready ? <div className="mt-6" /> : <div className="mt-6 mb-4"><Bar label="Cards made" value={ready + failed} max={all} /></div>}
        {stopped && <Trouble {...problemOf(stopped.reason, stopped.provider)} />}
        {finished && ready > 0 && <FindPhotos />}
        <RemoveAll cards={cards.filter((c) => c.status === 'failed')} alone={finished && !ready} />
        <ul className={`rows jobs pics${stopped ? ' mt-4' : ''}`}>
          {cards.map((c) => (c.status === 'failed' ? <li key={c.id} className="bad"><Icon name="alert" /><Failed card={c} /></li> : (
            <li key={c.id} className={c.status === 'draft' ? 'ok' : c.status === 'making' ? 'run' : 'wait'}>
              {c.status === 'draft' && !c.stage ? <Icon name="check" /> : c.status !== 'queued' ? <span className="spin" /> : <span className="dot" />}
              {c.photo ? <img src={c.photo} alt="" /> : <span className="no" />}
              <span lang={c.learning}>{nameOf(c)}</span>
              <span className="sm muted">{labelOf(c)}</span>
            </li>
          )))}
        </ul>
        <div className="foot">
          {stopped ? (
            <>
              {ready ? <Button type="button" variant="secondary" onClick={check}>Check the {ready} ready</Button> : <Link className={buttonVariants({ variant: 'secondary' })} href="/settings">Open Settings</Link>}
              <Button key="again" type="button" onClick={again}><Icon name="retry" />Try again</Button>
            </>
          ) : finished ? (!ready ? <><span /><Link className={buttonVariants({ variant: 'secondary' })} href="/add"><Icon name="plus" />Add other words</Link></> :
            <><span /><Button key="check" type="button" autoFocus onClick={check}>Check {count(ready, 'card')}<Key>Enter</Key></Button></>
          ) : (
            <><p className="sm muted">You can leave this page. The cards will wait on Today.</p>{queued.length > 0 && <Button type="button" variant="ghost" className="ml-auto" onClick={stop}>Stop making</Button>}<Button key="wait" type="button" variant="secondary" disabled={!ready} onClick={check}>Check cards</Button></>
          )}
        </div>
      </div>
    </main>
  );
}
