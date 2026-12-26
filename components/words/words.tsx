'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { Strength, WordFacts } from '@/lib/contract';
import { LEARNING_INFO, NATIVE_INFO, type Native } from '@/lib/languages';
import { isFrame } from '@/lib/core/frame';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { StrengthBar } from './strength';
import { useShell } from '../shell';
import { own, Segmented } from '../common';
import { FindPhotos } from '../find-photos';
import { BY, countBy, factName, fits, type FactFilter } from './facts';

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

// Arabic is searched the way it is typed: without vowel marks, and with any form of alef.
const flat = (text: string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[أإآ]/g, 'ا').trim();
const says = (r: WordRow, query: string) => [r.term, r.meaning, r.also ?? ''].some((text) => flat(text).includes(query));

/** Someone came here for the words of one kind. */
const asked = (filter: FactFilter) => Object.values(filter).some(Boolean);

export function Words({ rows, view: first, filter: from }: { rows: WordRow[]; view: View; filter: FactFilter }) {
  const { toast, refreshBatch, learning, home } = useShell();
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
  const due = rows.filter((r) => r.isDue).length;
  const isWord = /^[\p{Script=Latin}'’ -]+$/u.test(q.trim());
  const elsewhere = (tab !== 'all' || filtered) && rows.some((r) => says(r, query));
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
  const name = (label: string, t: Tab) => ({ value: t, label: <>{label} <span className="num">{inTab[t].length}</span></> });
  return (
    <main className="wrap">
      <div className="head" style={{ marginBottom: 'var(--s5)' }}><h1>My words</h1>{tab === 'due' && due > 0 && <Link className={buttonVariants()} href="/review">Review {count(due, 'word')}</Link>}</div>
      <div className="tools">
        <div className="srch"><Icon name="search" /><label className="sr" htmlFor="search">Search words</label><Input id="search" type="search" dir="auto" placeholder={`Search in ${language} or ${NATIVE_INFO[home].name.replace(/^(Egyptian|Standard) /, '')}`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Segmented label="Filter" value={tab} options={[name('All', 'all'), name('Due', 'due'), name('New', 'new'), ...(tab === 'paused' || rows.some((r) => r.paused) ? [name('Paused', 'paused')] : [])]} onChange={setTab} />
        <Segmented<View> className="views" label="View" value={view} options={[{ value: 'list', label: <><Icon name="list" /><span className="sr">List</span></> }, { value: 'grid', label: <><Icon name="grid" /><span className="sr">Grid</span></> }]} onChange={show} />
        <div className="by">
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger aria-label="Order"><SelectValue>{SORTS[sort].label}</SelectValue></SelectTrigger>
              <SelectContent>{(Object.keys(SORTS) as Sort[]).map((s) => <SelectItem key={s} value={s}>{SORTS[s].label}</SelectItem>)}</SelectContent>
            </Select>
            {facts.length > 0 && BY.map(({ by, label, any }) => (
              <Select key={by} value={filter[by] ?? ANY} onValueChange={(v) => setFilter({ ...filter, [by]: v === ANY ? undefined : v })}>
                <SelectTrigger aria-label={label}><SelectValue>{filter[by] ? factName(filter[by]) : label}</SelectValue></SelectTrigger>
                <SelectContent><SelectItem value={ANY}>{any}</SelectItem>{countBy(facts, by).map(({ value, count }) => <SelectItem key={value} value={value} side={String(count)}>{factName(value)}</SelectItem>)}</SelectContent>
              </Select>
            ))}
            {filtered && <Button type="button" variant="ghost" aria-label="Clear the filters" onClick={() => setFilter({})}><Icon name="x" /><span className="t">Clear</span></Button>}
        </div>
      </div>
      {tab === 'all' && !query && !filtered && <FindPhotos />}
      {shown.length > 0 && view === 'grid' ? (
        <ul className="wg">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/words/${r.id}`} prefetch={false}>
                <span className="pic">{r.photo ? <img src={r.photo} alt="" loading="lazy" decoding="async" /> : isFrame(r.term) && <Icon name="blocks" />}{!r.isDue && <span className="n">{r.when}</span>}</span>
                <span className="named"><b lang={learning}><Frame term={r.term} /></b><StrengthBar is={r.strength} /></span><span className="own m muted" {...own(r.native)}>{r.meaning}</span>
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
                <b lang={learning}><Frame term={r.term} /></b><span className="n muted">{r.when}<StrengthBar is={r.strength} /></span><span className="own m" {...own(r.native)}>{r.meaning}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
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
