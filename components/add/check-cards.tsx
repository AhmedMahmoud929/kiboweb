'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { Batch, CardData } from '@/lib/contract';
import type { Cards } from '@/lib/core/limits';
import { headword } from '@/lib/core/term';
import { tongueOf } from '@/lib/languages';
import { Icon } from '../icon';
import { KindTag } from '../kind';
import { PhotoDialog } from '../photo-dialog';
import { Moment, Sentence } from '../sentence';
import { useShell } from '../shell';
import { Hear, Key, Own } from '../common';
import { FindPhotos } from '../find-photos';
import { FactBadge, TypeBadge } from '../words/fact-badge';
import { Edit } from '../words/word';
import { WorthBadge, WorthWhy } from '../words/worth';
import { Failed, nameOf, RemoveAll, useAct, useRemove } from './failed';

const wordsCount = (n: number) => (n === 1 ? '1 word' : `${n} words`);

export function CheckCards() {
  const router = useRouter();
  const { batch, setBatch, refreshBatch, toast } = useShell();
  const remove = useRemove();
  const act = useAct();
  const [editing, setEditing] = useState<string | null>(null);
  const [photoOf, setPhotoOf] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const [waits, setWaits] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(refreshBatch, [refreshBatch]);

  const failed = batch.cards.filter((c) => c.status === 'failed');
  const ready = batch.cards.filter((c) => c.status === 'draft');
  const making = batch.cards.length - failed.length - ready.length;

  const accept = async () => {
    if (!ready.length || busy) return;
    setBusy(true);
    const n = ready.length;
    try {
      setBatch(await api<Batch>('POST', 'batch', { do: 'accept', ids: ready.map((c) => c.id) }));
      const { held } = await api<{ held: Cards }>('GET', 'today').catch(() => ({ held: { new: 0, reviews: 0 } }));
      setWaits(Math.min(held.new, n));
      setAdded(n);
      window.scrollTo(0, 0);
    } catch (e) {
      toast(messageOf(e));
    }
    setBusy(false);
  };
  const review = () => router.push('/review');
  useKeys({ 'Ctrl+Enter': !added && !editing && accept, Enter: added > 0 && review });

  if (added) {
    const names = failed.map((c) => `“${nameOf(c)}”`);
    const still = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are` : `${names[0]} is`;
    return (
      <main className="wrap">
        <div className="empty" data-not-study="">
          <span className="big-tick"><Icon name="check" /></span>
          <h1>{wordsCount(added)} added</h1>
          <p className="muted">{waits ? `${waits < added ? `${added - waits} for today, and ${waits}` : added === 1 ? 'It' : 'They'} ${waits === 1 ? 'waits' : 'wait'} for another day, because of your daily limit.` : `${added === 1 ? 'It is' : 'They are'} due now.`}{names.length > 0 && ` ${still} still waiting to be fixed.`}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {names.length > 0 && <Button type="button" variant="secondary" onClick={() => setAdded(0)}>Fix {wordsCount(names.length)}</Button>}
            <Button type="button" autoFocus onClick={review}>Start review<Key>Enter</Key></Button>
          </div>
        </div>
      </main>
    );
  }
  if (!failed.length && !ready.length)
    return (
      <main className="wrap">
        <div className="empty" data-not-study="">
          <h1>{making ? 'The cards aren’t ready yet' : 'No cards to check'}</h1>
          <p className="muted">{making ? 'You can wait here or come back later.' : 'New cards wait here until you look at them.'}</p>
          <Link className={buttonVariants()} href={making ? '/add/progress' : '/add'}>{making ? 'See the progress' : <><Icon name="plus" />Add words</>}</Link>
        </div>
      </main>
    );
  const onlyFailed = !ready.length && !making;
  const photoCard = ready.find((c) => c.id === photoOf);
  return (
    <main className="wrap">
      <div className="mx-auto max-w-[960px]">
        <h1>{onlyFailed ? `${failed.length === 1 ? '1 word needs' : `${failed.length} words need`} a look` : 'Check your new cards'}</h1>
        <p className="lead muted">{onlyFailed ? 'Choose what to do with each one.' : 'Fix anything that looks wrong. Nothing joins your words until you add it.'}</p>
        {ready.length > 0 && <div className="mt-5"><FindPhotos /></div>}
        <RemoveAll cards={failed} alone={onlyFailed} />
        <ul className="rows cards mt-3">
          {failed.map((c) => <li key={c.id} className="bad"><Failed card={c} /></li>)}
          {ready.map((c) => {
            if (!c.data) return null;
            const shown = headword(c.data.term, c.data.facts?.type ?? c.data.pos, c.data.learning);
            return (
            <li key={c.id}>
              <div className="im">
                {c.data.image && <img src={c.data.image.url} alt={c.data.image.alt || `Photo for ${c.data.term}`} />}
                <Button type="button" variant="secondary" onClick={() => setPhotoOf(c.id)}>{c.data.image ? 'Change photo' : 'Add a photo'}</Button>
              </div>
              {editing === c.id ? (
                <><Edit inList id={c.id} data={c.data} onDone={() => { setEditing(null); refreshBatch(); }} onCancel={() => setEditing(null)} /><span /></>
              ) : (
                <>
                  <div>
                    <div className="t"><h2 lang={c.data.learning}>{shown}</h2><Hear learning={c.data.learning} text={shown} label={`Hear ${shown}`} /><Own native={c.data.native} known={c.data.home?.short}>{c.data.short.native}</Own></div>
                    <p className="tags">{c.data.facts ? <><FactBadge by="type" value={c.data.facts.type} /><FactBadge by="cefr" value={c.data.facts.cefr} /><FactBadge by="topic" value={c.data.facts.topic} /></> : c.data.pos && <TypeBadge pos={c.data.pos} />}{c.data.worth && <WorthBadge verdict={c.data.worth.verdict} />}</p>
                    {c.data.worth && (
                      <div className="verdict-of">
                        <WorthWhy worth={c.data.worth} have={c.have} native={c.data.native} learning={c.data.learning} />
                        {c.data.worth.instead && !c.have && <Button type="button" variant="secondary" onClick={() => act({ do: 'swap', id: c.id })}>Use “{c.data.worth.instead}” instead</Button>}
                      </div>
                    )}
                    <p className="ex"><Sentence text={c.data.example} learning={c.data.learning} /></p>
                    <Situations data={c.data} />
                  </div>
                  <div className="flex flex-col">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${c.data.term}`} onClick={() => setEditing(c.id)}><Icon name="edit" /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${c.data.term}`} onClick={() => remove(c)}><Icon name="trash" /></Button>
                  </div>
                </>
              )}
            </li>
            );
          })}
        </ul>
        {onlyFailed ? <div className="foot"><span /><Link className={buttonVariants({ variant: 'secondary' })} href="/add"><Icon name="plus" />Add other words</Link></div> : <div className="stick">
          <p className="sm muted">{[failed.length && `${wordsCount(failed.length)} still ${failed.length === 1 ? 'needs' : 'need'} a look.`, making && `${making === 1 ? '1 card is' : `${making} cards are`} still being made.`].filter(Boolean).join(' ')}</p>
          <Button type="button" disabled={!ready.length || editing !== null} onClick={accept}>{ready.length ? `Add ${wordsCount(ready.length)}` : 'Add words'}<Key>Ctrl Enter</Key></Button>
        </div>}
      </div>
      {photoCard?.data && <PhotoDialog id={photoCard.id} data={photoCard.data} onClose={() => setPhotoOf(null)} onChanged={() => { setPhotoOf(null); refreshBatch(); }} />}
    </main>
  );
}

/** The first situation, and the others on demand. */
function Situations({ data }: { data: CardData }) {
  const [open, setOpen] = useState(false);
  const [first, ...others] = data.situations;
  return (
    <>
      {first && <Own native={tongueOf(first.ask.native, data)} className="sit"><KindTag situation={first} data={data} /><Moment situation={first} data={data} /></Own>}
      {open ? others.map((s) => <Own key={s.ask.native} native={tongueOf(s.ask.native, data)} className="sit"><KindTag situation={s} data={data} /><Moment situation={s} data={data} /></Own>)
        : <Button type="button" variant="ghost" className="-ml-3.5 mt-1" onClick={() => setOpen(true)}><Icon name="down" />{count(others.length, 'more question')}</Button>}
    </>
  );
}
