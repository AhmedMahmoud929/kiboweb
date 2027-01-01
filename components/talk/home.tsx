'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError, messageOf } from '@/lib/client/api';
import type { Reason } from '@/lib/core/errors';
import { count, dayLabel } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { MAX_WISH, TALK_KINDS, type TalkCard, type TalkHome, type ProviderId, type TalkKind } from '@/lib/contract';
import { TELL_ROUNDS } from '@/lib/core/talk-sizes';
import { problemOf } from '@/lib/providers';
import { Key, Modal, own, Own, Segmented, Trouble } from '../common';
import { Icon } from '../icon';
import { Change } from '../repair';
import { useShell } from '../shell';
import { Place } from '../structures/place';
import { picturesOf } from './parts';
import { Ring } from './score';
import { HABIT, KIND, sizeOf } from './words';

const LOOK_MS = 2500;
/** Pictures arrive a little after the scenes. */
const PICTURES_MS = 120_000;
/** Scores that make the average: one good day does not change it much. */
const AVERAGED = 5;

/** The next scene, others to choose from, one's own idea, and what comes back again and again. */
export function TalkHomePage({ initial, provider }: { initial: TalkHome; provider: ProviderId }) {
  const router = useRouter();
  const { learning, native, toast } = useShell();
  const [home, setHome] = useState(initial);
  useEffect(() => setHome(initial), [initial]);
  const { ready, done, making, slips, habits, stopped } = home;
  const busy = making.length > 0;
  const bare = ready.some((t) => !t.image);
  const [since] = useState(() => Date.now());
  useEffect(() => {
    if (!busy && !bare) return;
    const timer = setInterval(() => {
      if (!busy && Date.now() - since > PICTURES_MS) return clearInterval(timer);
      api<TalkHome>('GET', 'talk').then(setHome, () => {});
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [busy, bare, since]);
  const tell = (what: 'fill' | 'others') => api<TalkHome>('POST', 'talk', { do: what }).then(setHome, (e) => toast(messageOf(e)));

  const top = ready.find((t) => t.open) ?? ready.find((t) => t.kind === 'chat') ?? ready[0];
  const others = ready.filter((t) => t !== top);
  // One of each kind comes first.
  const lead = TALK_KINDS.flatMap((kind) => others.find((t) => t.kind === kind) ?? []);
  const rest = [...lead, ...others.filter((t) => !lead.includes(t))];
  const problem = stopped && !busy ? problemOf(stopped.reason, stopped.provider) : null;
  const [tab, setTab] = useState<'next' | 'done'>('next');
  const [only, setOnly] = useState<TalkKind | 'all'>('all');
  const list = useRef<HTMLElement>(null);
  const [asking, setAsking] = useState(false);
  useKeys({ Enter: top && !asking && (() => router.push(`/talk/${top.id}`)) });
  const shown = (tab === 'next' ? rest : done).filter((t) => only === 'all' || t.kind === only);
  const seeDone = () => { setTab('done'); setOnly('all'); requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  const fixes = slips > 0 && <div className="old"><p>{count(slips, 'old mistake')} to say right</p><Link className={buttonVariants({ variant: 'secondary' })} href="/talk/fixes">Say them right</Link></div>;
  return (
    <main className="wrap structures talks">
      <div className="head"><h1>Speak and write</h1><div className="does"><Button type="button" variant="secondary" aria-label="Your own situation" onClick={() => setAsking(true)}><Icon name="plus" /><span>Your own situation</span></Button><Blank /></div></div>
      <div className={done.length ? 'front' : undefined}>
        <div className="first">
          {top ? (
            <Place pictures={picturesOf(top.image, top.title)}>
              <section className="hero">
                <div><p className="size">{top.open ? 'You are in the middle of this' : 'Next for you'}</p><h2 lang={learning}>{top.title}</h2><p className="size">{top.kind === 'chat' ? withWhom(top) : sizeOf(top)}</p><Own native={native}>{top.place}</Own></div>
                <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href={`/talk/${top.id}`} autoFocus>{top.open ? 'Go on' : 'See the scene'}<Key>Enter</Key></Link>
              </section>
            </Place>
          ) : !problem && (
            <section className="hero solo"><div><h2>{done.length ? 'New scenes are being written' : 'Your first scenes are being written'}</h2><p>They are made around your own words. It takes about half a minute.</p></div><span className="spin" /></section>
          )}
        </div>
        {done.length > 0 && <SoFar home={home} onAll={seeDone}>{fixes}</SoFar>}
      </div>
      {problem && <div className="mt-5"><Trouble title={`New scenes weren’t written. ${problem.title}`} fix={problem.fix} /><Button type="button" variant="secondary" className="mt-3" onClick={() => tell('fill')}><Icon name="retry" />Try again</Button></div>}
      {!done.length && fixes}
      {(rest.length > 0 || done.length > 0 || (busy && top)) && (
        <section ref={list} className="all-of">
          <div className="choosing">
            {done.length > 0 ? <Segmented label="Which ones" value={tab} onChange={setTab} options={[{ value: 'next', label: <>To do <span className="num">{rest.length}</span></> }, { value: 'done', label: <><Icon name="check" />Done <span className="num">{done.length}</span></> }]} /> : <h2>More to choose from</h2>}
            <Select value={only} onValueChange={(kind) => setOnly(kind as TalkKind | 'all')}>
              <SelectTrigger aria-label="Kind"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All kinds</SelectItem>{TALK_KINDS.map((kind) => <SelectItem key={kind} value={kind}>{KIND[kind].name}</SelectItem>)}</SelectContent>
            </Select>
            {tab === 'next' && <Button type="button" variant="ghost" disabled={busy} onClick={() => tell('others')}>{busy ? <span className="spin" /> : <Icon name="retry" />}{busy ? 'Writing new ones' : 'Other ideas'}</Button>}
          </div>
          {shown.length ? (tab === 'next' ? <Cards cards={shown} /> : <Done key={only} cards={shown} />)
            : <p className="muted none">{tab === 'done' ? 'None of this kind is done yet.' : busy ? 'New ones are on their way.' : 'Nothing of this kind is waiting. “Other ideas” writes new ones.'}</p>}
        </section>
      )}
      {habits.length > 0 && (
        <section>
          <h2>What comes back</h2>
          <ul className="rows habits">{habits.map((h) => <li key={h.kind}><b>{HABIT[h.kind]}</b><p lang={learning} dir="ltr"><Change from={h.from} to={h.to} /></p><span className="sm muted num">{h.times} times</span></li>)}</ul>
          <p className="sm muted mt-3">New scenes are chosen so that you need these.</p>
        </section>
      )}
      {asking && <Wish provider={provider} onClose={() => setAsking(false)} />}
    </main>
  );
}

/** A conversation is chosen by who is in it. */
const withWhom = (t: TalkCard) => (t.kind === 'chat' && t.partner ? `With ${t.partner.name}, ${t.partner.who}` : KIND[t.kind].name);

/** What was done so far: how it was marked, and the newest ones. */
function SoFar({ home: { done, scores, slips }, onAll, children }: { home: TalkHome; onAll: () => void; children: ReactNode }) {
  const { learning } = useShell();
  const last = scores.slice(-AVERAGED);
  const average = last.length ? Math.round(last.reduce((a, b) => a + b, 0) / last.length) : null;
  return (
    <aside className="so-far" aria-label="So far">
      {average !== null && (
        <div className="mean">
          <Ring total={average} big />
          <div><h2>Your score</h2><p className="sm muted">{last.length > 1 ? `Average of the last ${last.length}` : 'From one so far'}</p>
            {scores.length > 1 && <span className="climb" role="img" aria-label={`Scores so far: ${scores.join(', ')}`}>{scores.map((n, i) => <i key={i} style={{ height: `${Math.max(6, n)}%` }} />)}</span>}</div>
        </div>
      )}
      <div className="lately">
        <div className="top-of"><h2>{count(done.length, 'scene')} done</h2><Button type="button" variant="ghost" onClick={onAll}>See all</Button></div>
        <ul>{done.slice(0, average === null || !slips ? 5 : 4).map((t) => <li key={t.id}><Link href={`/talk/${t.id}`} prefetch={false}><Mark card={t} /><span lang={learning}>{t.title}</span></Link></li>)}</ul>
      </div>
      {children}
    </aside>
  );
}

/** Done, with the newest score when it has one. */
const Mark = ({ card: { scores } }: { card: TalkCard }) => { const total = scores.at(-1); return total === undefined ? <span className="gauge bare"><Icon name="check" /><span className="sr">Done</span></span> : <Ring total={total} />; };

const AT_FIRST = 8;
/** What is done, with what it was worth. */
function Done({ cards }: { cards: TalkCard[] }) {
  const { learning } = useShell();
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="done-list">
        {(all ? cards : cards.slice(0, AT_FIRST)).map((t) => {
          const [first = 0] = t.scores;
          const now = t.scores.at(-1) ?? 0;
          const talks = t.kind === 'tell' ? Math.ceil(t.times / TELL_ROUNDS) : t.times;
          return (
            <li key={t.id}>
              <Link href={`/talk/${t.id}`} prefetch={false}>
                <Mark card={t} />
                <span className="what"><b lang={learning}>{t.title}</b><span className="sm muted"><Icon name={KIND[t.kind].icon} />{withWhom(t)}</span></span>
                <span className="sm muted num often">{t.open ? 'Started again' : t.kind === 'tell' && t.times % TELL_ROUNDS ? `${t.times % TELL_ROUNDS} of ${TELL_ROUNDS} tries` : talks > 1 ? `${talks} times` : ''}{t.scores.length > 1 && now !== first && <span className={now > first ? 'up' : undefined}>{first} to {now}</span>}</span>
                <span className="sm muted num on">{t.doneAt !== null && dayLabel(t.doneAt)}</span>
                <Icon name="right" />
              </Link>
            </li>
          );
        })}
      </ul>
      {!all && cards.length > AT_FIRST && <Button type="button" variant="secondary" className="mt-4" onClick={() => setAll(true)}>Show all {cards.length}</Button>}
    </>
  );
}

const Cards = ({ cards }: { cards: TalkCard[] }) => {
  const { learning } = useShell();
  return (
    <ul className="scenes">
      {cards.map((t) => (
        <li key={t.id}>
          <Link href={`/talk/${t.id}`} prefetch={false}>
            <span className="thumb">{t.image
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={t.image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <Icon name={KIND[t.kind].icon} />}</span>
            <b lang={learning}>{t.title}</b>
            <span className="sm muted num"><Icon name={KIND[t.kind].icon} />{t.open ? 'Begun, go on' : t.kind === 'chat' ? withWhom(t) : sizeOf(t)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
};

function Blank() {
  const router = useRouter();
  const { toast } = useShell();
  const open = () => api<{ id: string }>('POST', 'talk', { do: 'blank' }).then(({ id }) => router.push(`/talk/${id}`), (e) => toast(messageOf(e)));
  return <Button type="button" variant="secondary" aria-label="Check my text" onClick={open}><Icon name="edit" /><span>Check my text</span></Button>;
}

const WISHES: Record<TalkKind, string> = {
  chat: 'A job interview, they ask about my last project',
  tell: 'Introduce myself to a new team',
  write: 'An email to ask my manager for a day off',
};
/** The learner's own situation, in any language. */
function Wish({ provider, onClose }: { provider: ProviderId; onClose: () => void }) {
  const { native } = useShell();
  const router = useRouter();
  const [kind, setKind] = useState<TalkKind>('chat');
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Reason | 'other' | null>(null);
  const make = async () => {
    if (wish.trim().length < 3 || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      const { id } = await api<{ id: string }>('POST', 'talk', { do: 'wish', kind, wish });
      router.push(`/talk/${id}`);
    } catch (e) {
      setFailed((e instanceof ApiError && e.reason) || 'other');
      setBusy(false);
    }
  };
  const problem = failed && problemOf(failed, provider);
  return (
    <Modal title={busy ? 'Writing your scene' : 'Your own situation'} onClose={onClose}>
      {busy ? <div className="making" role="status"><p className="own" {...own(native)} dir="auto">{wish}</p><p className="muted"><span className="spin" />About half a minute. It opens by itself.</p></div> : (
        <form className="wish" onSubmit={(e) => { e.preventDefault(); void make(); }}>
          <p className="muted">An interview, a call, a hard message. Write it in any language.</p>
          <Segmented label="Kind" value={kind} onChange={setKind} options={TALK_KINDS.map((value) => ({ value, label: KIND[value].name }))} />
          <label className="sr" htmlFor="wish">Your situation</label>
          <Textarea id="wish" data-first="" rows={3} {...(wish ? { dir: 'auto' } : {})} maxLength={MAX_WISH} placeholder={WISHES[kind]} value={wish} onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void make(); } }} />
          {problem && <Trouble title={`Your scene wasn’t written. ${problem.title}`} fix={problem.fix} />}
          <div className="acts"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={wish.trim().length < 3}>Write the scene<Key>Enter</Key></Button></div>
        </form>
      )}
    </Modal>
  );
}
