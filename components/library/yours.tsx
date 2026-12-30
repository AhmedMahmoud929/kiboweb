'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { count, dayLabel } from '@/lib/client/format';
import type { EpisodeCard } from '@/lib/contract';
import { SERIES_INFO } from '@/lib/core/series';
import { SOURCE_INFO } from '@/lib/core/sources';
import { Fresh, Segmented } from '../common';
import { Icon } from '../icon';
import { Shot } from './shot';
import { Trail } from './trail';

/** As many words as fit in a line; the page of the episode has them all. */
const SOME = 6;

/** An episode with what was done with it. Leads to the page that tells all of it. */
export function YourEpisode({ episode }: { episode: EpisodeCard }) {
  const { id, name, source, series, watchedAt, took } = episode;
  const words = took?.words ?? [];
  const { learning } = SOURCE_INFO[source];
  return (
    <div className="yours">
      <Shot episode={episode} />
      <span className="told-of">
        <b lang={learning}><Link href={`/library/${id}`} prefetch={false}>{name}</Link></b>
        <span className="sm muted">{series ? SERIES_INFO[series].name : SOURCE_INFO[source].name}{watchedAt !== null && `, finished ${dayLabel(watchedAt).replace('Today', 'today')}`}</span>
        <Trail episode={episode} />
        {words.length > 0 && <span className="sm"><span className="muted">Words: </span><span lang={learning}>{words.slice(0, SOME).join(', ')}</span>{words.length > SOME && <span className="muted"> and {words.length - SOME} more</span>}</span>}
      </span>
    </div>
  );
}

const GAPS = {
  any: { label: 'Everything', misses: () => true },
  shadow: { label: 'Not shadowed yet', misses: ({ took }: EpisodeCard) => took?.shadowed !== 'done' },
  words: { label: 'No words yet', misses: ({ took }: EpisodeCard) => !took?.words.length },
  structures: { label: 'No structures yet', misses: ({ took }: EpisodeCard) => !took?.structures },
  questions: { label: 'Questions not answered', misses: ({ score }: EpisodeCard) => !score },
};
type Missing = keyof typeof GAPS;
type Tab = 'watched' | 'started';
/** The choice stays while the learner opens an episode and comes back. */
let kept: { tab: Tab; missing: Missing } = { tab: 'watched', missing: 'any' };

/** Every episode that was opened. The finished ones come first. */
export function YourEpisodes({ episodes }: { episodes: EpisodeCard[] }) {
  const [tab, setTab] = useState<Tab>(kept.tab);
  const [missing, setMissing] = useState<Missing>(kept.missing);
  useEffect(() => { kept = { tab, missing }; }, [tab, missing]);
  const of = (t: Tab) => episodes.filter((e) => e.state === t);
  const done = of('watched');
  const shown = of(tab).filter(GAPS[missing].misses);
  const sum = (some: (e: EpisodeCard) => number) => done.reduce((n, e) => n + some(e), 0);
  const [words, structures, shadowed] = [sum((e) => e.took?.words.length ?? 0), sum((e) => e.took?.structures ?? 0), sum((e) => Number(e.took?.shadowed === 'done'))];
  return (
    <main className="wrap library">
      <Fresh />
      <Link className={buttonVariants({ variant: 'ghost', className: 'to-back' })} href="/library"><Icon name="left" />Library</Link>
      <div className="head"><div><h1>Your episodes</h1>{done.length > 0 && <p className="sm muted mt-1 num">{count(done.length, 'episode')} finished. You took {count(words, 'word')} and {count(structures, 'structure')} from them, and shadowed {shadowed}.</p>}</div></div>
      <div className="tools">
        <Segmented<Tab> label="Which episodes" value={tab} options={[{ value: 'watched', label: <>Finished <span className="num">{done.length}</span></> }, { value: 'started', label: <>Not finished <span className="num">{of('started').length}</span></> }]} onChange={setTab} />
        <Select value={missing} onValueChange={(m) => setMissing(m as Missing)}>
          <SelectTrigger aria-label="What is still missing"><SelectValue>{GAPS[missing].label}</SelectValue></SelectTrigger>
          <SelectContent>{(Object.keys(GAPS) as Missing[]).map((m) => <SelectItem key={m} value={m}>{GAPS[m].label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {shown.length > 0 ? <ul className="rows">{shown.map((e) => <li key={e.id}><YourEpisode episode={e} /></li>)}</ul>
        : missing !== 'any' && of(tab).length > 0 ? <div className="empty"><h2>None is missing that</h2><p className="muted">You did it with every episode here.</p><Button type="button" variant="secondary" onClick={() => setMissing('any')}>Show them all</Button></div>
        : tab === 'watched' ? <div className="empty"><h2>Nothing finished yet</h2><p className="muted">An episode comes here when you reach its end, or when you mark it as finished yourself.</p><Link className={buttonVariants()} href="/library">Find an episode</Link></div>
        : <div className="empty"><h2>Nothing left in the middle</h2><p className="muted">Episodes you open and don’t finish wait here.</p></div>}
    </main>
  );
}
