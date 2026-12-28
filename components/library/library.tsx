'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { videoId } from '@/lib/core/cues';
import { SERIES, SHOWN, TOPICS, type EpisodeCard, type EpisodeFilter, type EpisodeList, type LibraryState, type SeriesId, type SourceId, type Topic } from '@/lib/contract';
import { isSquare, symbolOf } from '@/lib/core/pictures';
import { SERIES_INFO } from '@/lib/core/series';
import { SOURCE_INFO } from '@/lib/core/sources';
import { Bar, Gap, Segmented } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { clockTime, TOPIC_ICONS, TOPIC_NAMES } from './words';

const POLL_MS = 1500;
const TYPING_MS = 250;
/** More sources than this don't fit beside the search. */
const MOST_SIDE = 2;
/** The choice stays while the learner opens an episode and comes back. */
let kept: Omit<EpisodeFilter, 'from'> = { source: null, topic: null, series: null, show: 'all', q: '' };
const SHOW_NAMES: Record<EpisodeFilter['show'], string> = { all: 'Finished or not', new: 'Not finished', watched: 'Finished', saved: 'Saved' };

export function Library({ initial, first }: { initial: LibraryState; first: EpisodeList }) {
  const [state, setState] = useState(initial);
  const { sources, topics, series: shows, total } = state;
  // What was chosen in another language is not here.
  const [filter, setFilter] = useState(() => ({ ...kept, source: kept.source && sources.includes(kept.source) ? kept.source : null, topic: topics ? kept.topic : null, series: kept.series && shows.includes(kept.series) ? kept.series : null }));
  const [list, setList] = useState<EpisodeList | null>(filter.source || filter.topic || filter.series || filter.q || filter.show !== 'all' ? null : first);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const asked = useRef(0);
  const { source, topic, series, show, q } = filter;
  const getting = state.state === 'getting';

  useEffect(() => {
    if (!getting) return;
    const timer = setInterval(() => void api<LibraryState>('GET', 'library').then(setState, () => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [getting]);
  const find = (from: number) => api<EpisodeList>('POST', 'library', { do: 'find', ...filter, from });
  useEffect(() => {
    kept = filter;
    const mine = ++asked.current;
    const timer = setTimeout(() => void find(0).then((l) => { if (mine === asked.current) { setList(l); setFailed(false); } }, () => { if (mine === asked.current) setFailed(true); }), q ? TYPING_MS : 0);
    return () => clearTimeout(timer);
    // Again when more episodes arrived.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, topic, series, show, q, total]);
  const showMore = async () => {
    if (!list || more) return;
    setMore(true);
    const next = await find(list.episodes.length).catch(() => null);
    if (next) setList({ total: next.total, episodes: [...list.episodes, ...next.episodes] });
    setMore(false);
  };
  const again = () => void api<LibraryState>('POST', 'library', { do: 'again' }).then(setState, () => {});
  const setSource = (s: SourceId | 'all') => setFilter({ ...filter, source: s === 'all' ? null : s, series: s === 'shows' || s === 'all' ? filter.series : null });
  const plain = !source && !topic && !series && !q && show === 'all';
  const link = videoId(q);
  // What is shown above is not shown twice.
  const above = new Set(plain ? [...state.picks, ...state.going].map((e) => e.id) : []);

  if (state.state === 'failed')
    return (
      <main className="wrap">
        <h1>Library</h1>
        <div className="empty"><h2>The episodes didn’t arrive</h2><p className="muted">The lists come from the internet. Check your connection and try again.</p><Button type="button" onClick={again}><Icon name="retry" />Try again</Button></div>
      </main>
    );
  return (
    <main className="wrap library">
      <div className="head"><div><h1>Library</h1><p className="sm muted mt-1 num" role="status">{getting ? `Getting the episodes, ${total.toLocaleString('en')} so far` : `${total.toLocaleString('en')} episodes to follow with their text`}</p></div><Link className={buttonVariants({ variant: 'secondary', className: 'to-studio' })} href="/studio"><Icon name="music" />Studio, with songs</Link></div>
      {plain && state.going.length > 0 && (
        <section>
          <h2>Go on with</h2>
          <ul className="going">{state.going.map((e) => <li key={e.id}><Going episode={e} /></li>)}</ul>
        </section>
      )}
      {plain && state.picks.length > 0 && (
        <section>
          <h2>Picked for you</h2>
          <ul className="eps">{state.picks.map((e) => <li key={e.id}><Tile episode={e} why={e.why} /></li>)}</ul>
        </section>
      )}
      <section>
        <h2 className={plain && state.picks.length ? undefined : 'sr'}>All episodes</h2>
        <div className="tools">
          {sources.length > MOST_SIDE ? (
            <Select value={source ?? 'all'} onValueChange={(s) => setSource(s as SourceId | 'all')}>
              <SelectTrigger aria-label="Source"><SelectValue>{source ? SOURCE_INFO[source].name : 'All sources'}</SelectValue></SelectTrigger>
              <SelectContent><SelectItem value="all">All sources</SelectItem>{sources.map((s) => <SelectItem key={s} value={s}>{SOURCE_INFO[s].name}</SelectItem>)}</SelectContent>
            </Select>
          ) : sources.length > 1 && <Segmented<SourceId | 'all'> label="Source" value={source ?? 'all'} options={[{ value: 'all', label: 'All' }, ...sources.map((s) => ({ value: s, label: SOURCE_INFO[s].name }))]} onChange={setSource} />}
          <div className="srch"><Icon name="search" /><label className="sr" htmlFor="episodes">Search episodes</label><Input id="episodes" type="search" placeholder="Search titles" value={q} maxLength={100} onChange={(e) => setFilter({ ...filter, q: e.target.value })} /></div>
          <Select value={show} onValueChange={(s) => setFilter({ ...filter, show: s as EpisodeFilter['show'] })}>
            <SelectTrigger aria-label="Which episodes"><SelectValue>{SHOW_NAMES[show]}</SelectValue></SelectTrigger>
            <SelectContent>{SHOWN.map((s) => <SelectItem key={s} value={s}>{SHOW_NAMES[s]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {topics && source !== 'shows' && <ToggleGroup type="single" className="chips" aria-label="Topic" value={topic ?? ''} onValueChange={(t) => setFilter({ ...filter, topic: (t || null) as Topic | null })}>
          {TOPICS.map((t) => <ToggleGroupItem key={t} value={t}><Icon name={TOPIC_ICONS[t]} />{TOPIC_NAMES[t]}</ToggleGroupItem>)}
        </ToggleGroup>}
        {shows.length > 0 && (!source || source === 'shows') && <ToggleGroup type="single" className="chips" aria-label="Show" value={series ?? ''} onValueChange={(s) => setFilter({ ...filter, series: (s || null) as SeriesId | null, source: s ? 'shows' : filter.source })}>
          {SERIES.filter((s) => shows.includes(s)).map((s) => <ToggleGroupItem key={s} value={s}>{SERIES_INFO[s].name}</ToggleGroupItem>)}
        </ToggleGroup>}
        {failed ? <p className="muted" role="status">The list didn’t load. Check that KiboWeb is still running.</p>
          : !list || (getting && !list.total) ? <ul className="eps" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i}><Gap w="100%" h={150} /><Gap w="80%" h={20} mt={12} /></li>)}</ul>
          : list.total === 0 && link ? <div className="empty"><h2>This one isn’t in the library</h2><p className="muted">You can still learn structures from it.</p><Link className={buttonVariants()} href={`/structures/new?video=${link}`}>Learn structures from it</Link></div>
          : list.total === 0 && plain === false && show === 'saved' && !source && !topic && !series && !q ? <div className="empty"><h2>Nothing saved yet</h2><p className="muted">Press the bookmark on an episode to keep it here for later.</p><Button type="button" variant="secondary" onClick={() => setFilter({ ...filter, show: 'all' })}>Show all</Button></div>
          : list.total === 0 ? <div className="empty"><h2>No episodes found</h2><p className="muted">Try another word, or show all of them.</p><Button type="button" variant="secondary" onClick={() => setFilter({ source: null, topic: null, series: null, show: 'all', q: '' })}>Show all</Button></div>
          : (
            <>
              {!plain && <p className="sm muted mb-4 num" role="status">{count(list.total, 'episode')}</p>}
              <ul className="eps">{list.episodes.filter((e) => !above.has(e.id)).map((e) => <li key={e.id}><Tile episode={e} /></li>)}</ul>
              {list.episodes.length < list.total && <div className="mt-8 text-center"><Button type="button" variant="secondary" size="lg" aria-busy={more} onClick={showMore}>Show more</Button></div>}
            </>
          )}
      </section>
    </main>
  );
}

/** A square cover is shown whole. Many episodes share it, so what tells them apart stands beside it. */
const Shot = ({ episode: { image, seconds, at, state, source, name, topic } }: { episode: EpisodeCard }) => (
  <span className={isSquare(image) ? 'shot square' : 'shot'}>
    {isSquare(image) && <><span className="back" style={{ backgroundImage: `url(${JSON.stringify(image)})` }} /><span className="sign" aria-hidden="true">{symbolOf({ source, name, topic })}</span></>}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={image} alt="" decoding="async" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
    {state === 'watched' ? <span className="len"><Icon name="check" />Finished</span> : <span className="len num">{clockTime(seconds)}</span>}
    {state === 'started' && <Bar label={`${clockTime(at)} of ${clockTime(seconds)}`} value={at} max={seconds} />}
  </span>
);

function Tile({ episode, why }: { episode: EpisodeCard; why?: string }) {
  const { id, name, source, topic, series, mine, score } = episode;
  const note = why ?? (score ? `${score.right} of ${score.of} right` : mine ? `${mine} of your words` : '');
  return (
    <div className="savable">
      <Link className="ep" href={`/episode/${id}`} prefetch={false}>
        <Shot episode={episode} />
        <b lang={SOURCE_INFO[source].learning}>{name}</b>
        <span className="tags"><span className="sm muted">{series ? SERIES_INFO[series].name : SOURCE_INFO[source].name}</span>{topic && <Badge className="of-topic"><Icon name={TOPIC_ICONS[topic]} />{TOPIC_NAMES[topic]}</Badge>}</span>
        {note && <span className="sm note-of num">{note}</span>}
      </Link>
      <Save episode={episode} />
    </div>
  );
}

function Save({ episode: { id, name, saved: first } }: { episode: EpisodeCard }) {
  const { toast } = useShell();
  const [saved, setSaved] = useState(first);
  useEffect(() => setSaved(first), [first]);
  const change = () => {
    setSaved(!saved);
    void api('POST', `library/${id}`, { do: 'save', saved: !saved }).catch((e: unknown) => { setSaved(saved); toast(messageOf(e)); });
  };
  return <Button type="button" variant="secondary" size="icon" className="keep" aria-pressed={saved} aria-label={`Save “${name}” for later`} onClick={change}><Icon name="bookmark" /></Button>;
}

const Going = ({ episode }: { episode: EpisodeCard }) => (
  <Link className="ep wide" href={`/episode/${episode.id}`} prefetch={false}>
    <Shot episode={episode} />
    <span><b lang={SOURCE_INFO[episode.source].learning}>{episode.name}</b><span className="sm muted">{episode.series ? SERIES_INFO[episode.series].name : SOURCE_INFO[episode.source].name}</span><span className="sm muted num">{count(Math.max(1, Math.round((episode.seconds - episode.at) / 60)), 'minute')} left</span></span>
  </Link>
);
