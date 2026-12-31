'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { BatchCard, Strength, WordFacts } from '@/lib/contract';
import { LEARNING_INFO, NATIVE_INFO, type Native } from '@/lib/languages';
import { isFrame } from '@/lib/core/frame';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { STRENGTH_NAMES, StrengthBar } from './strength';
import { useShell } from '../shell';
import { own, Segmented } from '../common';
import { FindPhotos } from '../find-photos';
import { FactBadge, TopicIcon, toneOf } from './fact-badge';
import { Noted } from './noted';
import { Waiting } from './waiting';
import { BY, countBy, factName, fits, type By, type FactFilter } from './facts';

export interface WordRow { id: string; term: string; meaning: string; native: Native; /** The meaning in the learner's own language, where a card has both. */ also: string | null; photo: string | null; isNew: boolean; isDue: boolean; paused: boolean; strength: Strength; lapses: number; createdAt: number; when: string; facts: WordFacts | null }
export type View = 'list' | 'grid';
type Tab = 'all' | 'due' | 'new' | 'paused';
type Sort = keyof typeof SORTS;

const SORTS = {
  next: { label: 'Next review', by: null },
  newest: { label: 'Newest', by: (a: WordRow, b: WordRow) => b.createdAt - a.createdAt },
  az: { label: 'A to Z', by: (a: WordRow, b: WordRow) => a.term.localeCompare(b.term) },
  hardest: { label: 'Hardest', by: (a: WordRow, b: WordRow) => b.lapses - a.lapses },
};
/** The choice stays while the learner opens a word and comes back. */
let kept: { q: string; tab: Tab; sort: Sort; filter: FactFilter } = { q: '', tab: 'all', sort: 'next', filter: {} };

const ANY = 'any';
const ORDER: By[] = ['type', 'cefr', 'topic'];
/** Few enough to be seen all at once; the topics are in a list. */
const AS_BADGES = BY.filter((b) => b.by !== 'topic').toSorted((a, b) => ORDER.indexOf(a.by) - ORDER.indexOf(b.by));

// Arabic is searched the way it is typed: without vowel marks, and with any form of alef.
const flat = (text: string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ı', 'i').replace(/[أإآ]/g, 'ا').trim();
const says = (r: WordRow, query: string) => [r.term, r.meaning, r.also ?? ''].some((text) => flat(text).includes(query));

const waitingSays = (c: BatchCard, query: string) => [c.input, c.data?.term, c.data?.short.native, c.data?.home?.short].some((text) => text && flat(text).includes(query));

/** Someone came here for the words of one kind. */
const asked = (filter: FactFilter) => Object.values(filter).some(Boolean);

export function Words({ rows, today, view: first, filter: from }: { rows: WordRow[]; /** How many of them today brings, within the limits. */ today: number; view: View; filter: FactFilter }) {
  const { batch, toast, refreshBatch, learning, home } = useShell();
  const language = LEARNING_INFO[learning].name;
  const [q, setQ] = useState(() => (asked(from) ? '' : kept.q));
  const [tab, setTab] = useState<Tab>(() => (asked(from) ? 'all' : kept.tab));
  const [sort, setSort] = useState<Sort>(kept.sort);
  const [view, setView] = useState(first);
  const [filter, setFilter] = useState(() => (asked(from) ? from : kept.filter));
  useEffect(() => { kept = { q, tab, sort, filter }; }, [q, tab, sort, filter]);
  // A cookie, so that the server already sends the right view.
  const show = (next: View) => { setView(next); document.cookie = `words-view=${next}; path=/; max-age=31536000; samesite=lax`; };
  if (!rows.length)
    return (
      <main className="wrap">
        <h1>My words</h1>
        {batch.notes.length > 0 && <div className="mt-5"><Noted notes={batch.notes} /></div>}
        {batch.cards.length > 0 && <div className="mt-5"><Waiting cards={batch.cards} searched={false} /></div>}
        <div className="empty"><h2>Your words will be listed here</h2><p className="muted">Paste a list, or tap any {language} word in the app and add it.</p><Link className={buttonVariants()} href="/add"><Icon name="plus" />Add words</Link></div>
      </main>
    );

  const facts = rows.flatMap((r) => (r.facts ? [r.facts] : []));
  const filtered = asked(filter);
  const fit = filtered ? rows.filter((r) => fits(r.facts, filter)) : rows;
  const inTab: Record<Tab, WordRow[]> = { all: fit, due: fit.filter((r) => r.isDue), new: fit.filter((r) => r.isNew), paused: fit.filter((r) => r.paused) };
  const query = flat(q);
  const found = inTab[tab].filter((r) => !query || says(r, query));
  const { by } = SORTS[sort];
  const shown = by ? found.toSorted(by) : found;
  const inAll = rows.filter((r) => r.isDue).length;
  const isWord = /^[\p{Script=Latin}'’ -]+$/u.test(q.trim());
  // They have no review and no strength yet, so they stand only where all words are.
  const matching = query ? batch.cards.filter((c) => waitingSays(c, query)) : batch.cards;
  const waiting = tab === 'all' && !filtered ? matching : [];
  const elsewhere = (tab !== 'all' || filtered) && (rows.some((r) => says(r, query)) || matching.length > 0);
  const add = async () => {
    const word = q.trim();
    try {
      const { added } = await api<{ added: number }>('POST', 'words', { word });
      toast(added ? `Making a card for “${word}”. It will wait on Today.` : `The card for “${word}” is already being made.`);
      refreshBatch();
      setQ('');
    } catch (e) {
      toast(messageOf(e));
    }
  };
  // Each count is what a press would show, with the other choices as they are.
  const left = (by: By, value: string) => rows.filter((r) => (tab === 'all' || (tab === 'due' ? r.isDue : tab === 'new' ? r.isNew : r.paused)) && fits(r.facts, { ...filter, [by]: value })).length;
  const name = (label: string, t: Tab) => ({ value: t, label: <>{label} <span className="num">{inTab[t].length}</span></> });
  return (
    <main className="wrap">
      <div className="head" style={{ marginBottom: 'var(--s5)' }}><h1>My words</h1>{tab === 'due' && today > 0 && <Link className={buttonVariants()} href="/review">{today < inAll ? `Review ${count(today, 'word')} for today` : `Review ${count(today, 'word')}`}</Link>}</div>
      <div className="tools">
        <div className="srch"><Icon name="search" /><label className="sr" htmlFor="search">Search words</label><Input id="search" type="search" dir="auto" placeholder={`Search in ${language} or ${NATIVE_INFO[home].name.replace(/^(Egyptian|Standard) /, '')}`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Segmented label="Filter" value={tab} options={[name('All', 'all'), name('Due', 'due'), name('New', 'new'), ...(tab === 'paused' || rows.some((r) => r.paused) ? [name('Paused', 'paused')] : [])]} onChange={setTab} />
        <Segmented<View> className="views" label="View" value={view} options={[{ value: 'list', label: <><Icon name="list" /><span className="sr">List</span></> }, { value: 'grid', label: <><Icon name="grid" /><span className="sr">Grid</span></> }]} onChange={show} />
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger className="sort" aria-label="Order"><SelectValue>{SORTS[sort].label}</SelectValue></SelectTrigger>
          <SelectContent>{(Object.keys(SORTS) as Sort[]).map((s) => <SelectItem key={s} value={s}>{SORTS[s].label}</SelectItem>)}</SelectContent>
        </Select>
        {facts.length > 0 && (
          <Select value={filter.topic ?? ANY} onValueChange={(v) => setFilter({ ...filter, topic: v === ANY ? undefined : v })}>
            <SelectTrigger className="sort" aria-label="Topic"><SelectValue><span className="iconed">{filter.topic ? <><TopicIcon topic={filter.topic} />{factName(filter.topic)}</> : 'Any topic'}</span></SelectValue></SelectTrigger>
            <SelectContent><SelectItem value={ANY}>Any topic</SelectItem>{countBy(facts, 'topic').map(({ value }) => <SelectItem key={value} value={value} side={String(left('topic', value))}><span className="iconed"><TopicIcon topic={value} />{factName(value)}</span></SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
      {facts.length > 0 && (
        <div className="tag-sets">
          {AS_BADGES.map(({ by, label }) => (
            <ToggleGroup key={by} type="single" className="badge-set" aria-label={label} value={filter[by] ?? ''} onValueChange={(v) => setFilter({ ...filter, [by]: v || undefined })}>
              {countBy(facts, by).map(({ value }) => {
                const n = left(by, value);
                return <ToggleGroupItem key={value} value={value} className={toneOf(by, value)} data-none={n ? undefined : ''}>{factName(value)}<span className="n num">{n}</span></ToggleGroupItem>;
              })}
            </ToggleGroup>
          ))}
          {filtered && <Button type="button" variant="ghost" onClick={() => setFilter({})}><Icon name="x" />Clear</Button>}
        </div>
      )}
      {tab === 'all' && !filtered && <Noted notes={query ? batch.notes.filter((n) => flat(n.text).includes(query)) : batch.notes} />}
      <Waiting cards={waiting} searched={!!query} />
      {tab === 'all' && !query && !filtered && <FindPhotos />}
      {shown.length > 0 && view === 'grid' ? (
        <ul className="wg">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/words/${r.id}`} prefetch={false}>
                <span className="pic">{r.photo ? <img src={r.photo} alt="" loading="lazy" decoding="async" /> : isFrame(r.term) && <Icon name="blocks" />}{!r.isDue && <span className="n">{r.when}</span>}</span>
                <span className="named"><b lang={learning}><Frame term={r.term} /></b><StrengthBar is={r.strength} /></span><span className="own m muted" {...own(r.native)}>{r.meaning}</span>
                <About row={r} />
              </Link>
            </li>
          ))}
        </ul>
      ) : shown.length > 0 ? (
        <ul className="rows wl">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/words/${r.id}`} prefetch={false}>
                {r.photo ? <img src={r.photo} alt="" loading="lazy" decoding="async" /> : <span className="no">{isFrame(r.term) && <Icon name="blocks" />}</span>}
                <span className="titled"><b lang={learning}><Frame term={r.term} /></b><About row={r} /></span>
                <span className="own m" {...own(r.native)}>{r.meaning}</span>
                <span className="n"><When row={r} /><span className="grasp"><StrengthBar is={r.strength} bare />{!r.isNew && <span>{STRENGTH_NAMES[r.strength]}</span>}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : !(query && waiting.length) && (
        <div className="empty" style={{ marginTop: 'var(--s8)' }}>
          {!query && filtered ? <><h2>No words of this kind{tab === 'all' ? '' : ' here'}</h2><p className="muted">Try another level, type or topic.</p><Button type="button" variant="secondary" onClick={() => { setFilter({}); setTab('all'); }}>Show all words</Button></>
            : !query ? <><h2>{tab === 'due' ? 'Nothing is due now' : tab === 'paused' ? 'No paused words' : 'No new words'}</h2><p className="muted">{tab === 'due' ? 'Your next reviews are under All.' : tab === 'paused' ? 'All your words come back in reviews.' : 'Every word has been reviewed at least once.'}</p></>
            : <>
              <h2>No {tab === 'all' ? '' : `${tab} `}word matches “{q.trim()}”</h2>
              {elsewhere ? <><p className="muted">It is in your words, but not here.</p><Button type="button" onClick={() => { setTab('all'); setFilter({}); }}>Search all words</Button></>
                : isWord ? <><p className="muted">Add it and a card will be made for you.</p><Button type="button" onClick={add}><Icon name="plus" />Add “{q.trim()}”</Button></>
                : <p className="muted">Try another word, or search in {language}.</p>}
            </>}
        </div>
      )}
    </main>
  );
}

/** Its type, level and topic, or that it is a structure. */
function About({ row: { facts, term } }: { row: WordRow }) {
  if (!facts) return isFrame(term) && <span className="tags"><Badge><Icon name="blocks" />Structure</Badge></span>;
  return <span className="tags">{BY.toSorted((a, b) => ORDER.indexOf(a.by) - ORDER.indexOf(b.by)).map(({ by }) => <FactBadge key={by} by={by} value={facts[by]} />)}</span>;
}

/** When it comes back; what needs the learner stands out. */
const When = ({ row: { isDue, isNew, paused, when } }: { row: WordRow }) => (paused ? <Badge className="is-other"><Icon name="pause" />{when}</Badge> : isNew ? <Badge className="is-new"><Icon name="sprout" />{when}</Badge> : isDue ? <Badge className="is-due"><Icon name="clock" />{when}</Badge> : <span className="muted">{when}</span>);
