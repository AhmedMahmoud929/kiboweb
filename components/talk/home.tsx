'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, ApiError, messageOf } from '@/lib/client/api';
import type { Reason } from '@/lib/core/errors';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { MAX_WISH, TALK_KINDS, type TalkCard, type TalkHome, type ProviderId, type TalkKind } from '@/lib/contract';
import { TELL_ROUNDS } from '@/lib/core/talk-sizes';
import { problemOf } from '@/lib/providers';
import { Key, own, Own, Segmented, Trouble } from '../common';
import { Icon } from '../icon';
import { Change } from '../repair';
import { useShell } from '../shell';
import { Place } from '../structures/place';
import { picturesOf } from './parts';
import { HABIT, KIND, sizeOf } from './words';

const LOOK_MS = 2500;
/** Pictures arrive a little after the scenes. */
const PICTURES_MS = 120_000;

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
  useKeys({ Enter: top && (() => router.push(`/talk/${top.id}`)) });
  const problem = stopped && !busy ? problemOf(stopped.reason, stopped.provider) : null;
  return (
    <main className="wrap structures talks">
      <div className="head"><h1>Speak and write</h1><Blank /></div>
      {top ? (
        <Place pictures={picturesOf(top.image, top.title)}>
          <section className="hero">
            <div><h2 lang={learning}>{top.title}</h2><p className="size">{sizeOf(top)}</p><Own native={native}>{top.place}</Own></div>
            <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href={`/talk/${top.id}`} autoFocus>{top.open ? 'Go on' : 'See the scene'}<Key>Enter</Key></Link>
          </section>
        </Place>
      ) : !problem && (
        <section className="hero solo"><div><h2>Your first scenes are being written</h2><p>They are made around your own words. It takes about half a minute.</p></div><span className="spin" /></section>
      )}
      {problem && <div className="mt-5"><Trouble title={`New scenes weren’t written. ${problem.title}`} fix={problem.fix} /><Button type="button" variant="secondary" className="mt-3" onClick={() => tell('fill')}><Icon name="retry" />Try again</Button></div>}
      {slips > 0 && <div className="ready"><p><strong className="font-medium">{count(slips, 'old mistake')} to say right</strong></p><Link className={buttonVariants({ variant: 'secondary' })} href="/talk/fixes">Say them right</Link></div>}
      <Wish provider={provider} />
      {(rest.length > 0 || (busy && top)) && (
        <section>
          <div className="head tight"><h2>More to choose from</h2><Button type="button" variant="ghost" disabled={busy} onClick={() => tell('others')}>{busy ? <span className="spin" /> : <Icon name="retry" />}{busy ? 'Writing new ones' : 'Other ideas'}</Button></div>
          <Cards cards={rest} />
        </section>
      )}
      {habits.length > 0 && (
        <section>
          <h2>What comes back</h2>
          <ul className="rows habits">{habits.map((h) => <li key={h.kind}><b>{HABIT[h.kind]}</b><p lang={learning} dir="ltr"><Change from={h.from} to={h.to} /></p><span className="sm muted num">{h.times} times</span></li>)}</ul>
          <p className="sm muted mt-3">New scenes are chosen so that you need these.</p>
        </section>
      )}
      {done.length > 0 && <section><h2>Done before</h2><Cards cards={done} /></section>}
    </main>
  );
}

/** A conversation is chosen by who is in it. */
const withWhom = (t: TalkCard) => (t.kind === 'chat' && t.partner ? `With ${t.partner.name}, ${t.partner.who}` : KIND[t.kind].name);
/** What it is, or how far it got. */
const doneOf = (t: TalkCard) => t.open ? `${withWhom(t)}, go on` : !t.times ? (t.kind === 'chat' ? withWhom(t) : sizeOf(t))
  : t.kind === 'tell' && t.times % TELL_ROUNDS ? `${KIND.tell.name}, ${t.times % TELL_ROUNDS} of ${TELL_ROUNDS} tries, go on` : `${withWhom(t)}, ${t.times === 1 ? 'once' : `${t.times} times`}`;

const Cards = ({ cards }: { cards: TalkCard[] }) => {
  const { learning } = useShell();
  return (
    <ul className="texts">
      {cards.map((t) => (
        <li key={t.id}>
          <Link href={`/talk/${t.id}`} prefetch={false}>
            <span className="thumb">{t.image
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={t.image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <Icon name={KIND[t.kind].icon} />}</span>
            <span><b lang={learning}>{t.title}</b><span className="sm muted num"><Icon name={KIND[t.kind].icon} />{doneOf(t)}</span></span>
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
function Wish({ provider }: { provider: ProviderId }) {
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
  if (busy)
    return (
      <section className="hero solo making" role="status"><div><h2>Writing your scene</h2><p className="own" {...own(native)} dir="auto">{wish}</p><p>About half a minute.</p></div><span className="spin" /></section>
    );
  const problem = failed && problemOf(failed, provider);
  return (
    <section>
      <h2>Something you need to say</h2>
      <p className="sm muted mt-1">An interview, a call, a hard message. Write it in any language.</p>
      <form className="wish" onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <Segmented label="Kind" value={kind} onChange={setKind} options={(['chat', 'tell', 'write'] as const).map((value) => ({ value, label: KIND[value].name }))} />
        <div className="quick"><label className="sr" htmlFor="wish">Your situation</label><Input id="wish" {...(wish ? { dir: 'auto' } : {})} maxLength={MAX_WISH} autoComplete="off" placeholder={WISHES[kind]} value={wish} onChange={(e) => setWish(e.target.value)} />
          <Button variant="secondary" disabled={wish.trim().length < 3} ><span>Make it</span></Button></div>
        {problem && <Trouble title={`Your scene wasn’t written. ${problem.title}`} fix={problem.fix} />}
      </form>
    </section>
  );
}
