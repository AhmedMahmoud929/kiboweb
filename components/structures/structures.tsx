'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useKeys } from '@/lib/client/use-keys';
import { photoOf } from '@/lib/core/pictures';
import { Hear, Key } from '../common';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Lit, Place } from './place';

export interface Upcoming { line: string; pictures: string[]; begun: boolean }
export interface SaidLine { id: string; textId: string; line: string }
export interface TextLine { id: string; title: string; when: string; video: string | null; photo: string | null; state: 'ready' | 'busy' | 'failed'; owned: number; total: number }

const LOOK_MS = 2500;
/** Longer sentences are set smaller. */
const LONG = 90;
/** Lines shown on the page; the newest are the ones to be proud of. */
const SHOWN = 6;

/** The next sentence to learn, the ones that can be said already, and where they come from. */
export function Structures({ next, lines, texts }: { next: Upcoming | null; lines: SaidLine[]; texts: TextLine[] }) {
  const { learning } = useShell();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const busy = texts.some((t) => t.state === 'busy');
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), LOOK_MS);
    return () => clearInterval(timer);
  }, [busy, router]);
  useKeys({ Enter: next && (() => router.push('/practice')) });
  return (
    <main className="wrap structures">
      <div className="head">
        <h1>Structures</h1>
        <Link className={buttonVariants({ variant: 'secondary' })} href="/structures/new"><Icon name="plus" />New text</Link>
      </div>
      {next ? (
        <Place pictures={next.pictures}>
          <section className="hero">
            <div><h2 className={next.line.length > LONG ? 'quote long' : 'quote'} lang={learning}><Lit text={next.line} /></h2><p>{next.begun ? 'One more line to own it, about a minute' : '4 short scenes, about 3 minutes'}</p></div>
            <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href="/practice" autoFocus>Start<Key>Enter</Key></Link>
          </section>
        </Place>
      ) : (
        <section className="hero solo">
          <div><h2>{busy ? 'Your next sentence is on its way' : 'You can say every line you have here'}</h2><p>{busy ? 'It takes about a minute.' : 'Something new to watch or read brings new ones.'}</p></div>
          {!busy && <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href="/structures/new">Add a text</Link>}
        </section>
      )}
      <section>
        <h2>Lines you can say now</h2>
        {lines.length ? <ul className="rows lines-of">{(all ? lines : lines.slice(0, SHOWN)).map((l) => <li key={l.id}><p><Sentence text={l.line} /></p><span className="flex"><Hear text={l.line.replaceAll('*', '')} /><Link className={buttonVariants({ variant: 'ghost', size: 'icon' })} href={`/structures/${l.textId}?show=${l.id}`} prefetch={false} aria-label={`Open “${l.line.replaceAll('*', '')}”`}><Icon name="right" /></Link></span></li>)}</ul>
          : <p className="muted mt-3">Your first line will be here.</p>}
        {!all && lines.length > SHOWN && <Button type="button" variant="ghost" className="mt-3 -ml-3.5" onClick={() => setAll(true)}>See all {lines.length}</Button>}
      </section>
      <section>
        <h2>Your texts</h2>
        <ul className="texts">
          {texts.map((t) => (
            <li key={t.id}>
              <Link href={`/structures/${t.id}`} prefetch={false}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="thumb">{t.video || t.photo ? <img src={t.video ? photoOf(t.video) : t.photo ?? ''} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <Icon name="reading" />}</span>
                <span><b lang={learning}>{t.title}</b>
                  <span className="sm muted num">{t.state === 'busy' && !t.total ? 'Finding structures' : t.state === 'failed' && !t.total ? 'It wasn’t read. Open it to try again' : !t.total ? 'Nothing new to learn in it' : t.owned === t.total ? <><Icon name="check" />All {t.total}</> : t.owned ? `${t.owned} of ${t.total} yours` : `${t.total} to learn`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
