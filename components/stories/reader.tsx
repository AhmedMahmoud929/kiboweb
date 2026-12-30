'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { useKeys } from '@/lib/client/use-keys';
import { canSpeak, hush, speakAll } from '@/lib/client/voice';
import type { Chapter, ChapterRow, ProviderId, StoryRow, StoryWord } from '@/lib/contract';
import { sentencesOf } from '@/lib/core/story';
import type { Learning } from '@/lib/languages';
import { Key, Own } from '../common';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Confetti } from './confetti';
import { Book, GenreBadge } from './genres';
import { MissedList, Questions, type Missed } from './questions';

const never = () => () => {};
type Story = Omit<StoryRow, 'chapters'> & { chapters: { id: string; number: number; read: boolean }[] };

/** The text of a chapter. Any word can be tapped for its meaning. */
export function Tale({ chapter, learning, at = null, onHear }: { chapter: Chapter; learning: Learning; /** The paragraph being read aloud. */ at?: number | null; /** Reads aloud from a paragraph on. */ onHear?: (i: number) => void }) {
  return (
    <div className="tale" data-reading>
      {chapter.paragraphs.map((p, i) => <p key={i} className={i === at ? 'now' : undefined}>{sentencesOf(p, learning).map((s, j) => <Fragment key={j}><Sentence text={s.trimEnd()} learning={learning} />{/\s$/.test(s) && ' '}</Fragment>)}{onHear && <button type="button" className="hear-it" aria-label={`Listen from paragraph ${i + 1}`} onClick={() => onHear(i)}><Icon name={i === at ? 'pause' : 'sound'} /></button>}</p>)}
    </div>
  );
}

/** One chapter: read it, answer a few questions, and see which words it had. */
export function Reader({ story, chapter: { id, number, data, readAt, score }, provider }: { story: Story; chapter: ChapterRow; provider: ProviderId }) {
  const router = useRouter();
  const { toast, voice } = useShell();
  const { learning, total, title } = story;
  const [mode, setMode] = useState<'read' | 'ask' | 'end'>('read');
  const [result, setResult] = useState(score);
  /** The paragraph being read aloud. */
  const [aloud, setAloud] = useState<number | null>(null);
  const [missed, setMissed] = useState<Missed[]>([]);
  /** Where listening stopped last time. */
  const place = `listen:${id}`;
  const [left, setLeft] = useState(0);
  useEffect(() => setLeft(Number(localStorage.getItem(place) ?? 0)), [place]);
  /** The end of the text was on the screen. */
  const [reached, setReached] = useState(false);
  const last = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode !== 'read' || !last.current) return;
    const seen = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) setReached(true); });
    seen.observe(last.current);
    return () => seen.disconnect();
  }, [mode]);
  const first = readAt === null;
  const later = story.chapters.find((c) => c.number === number + 1);
  const earlier = story.chapters.find((c) => c.number === number - 1);
  const plain = useMemo(() => data.paragraphs.map((p) => p.replaceAll('*', '')), [data]);
  const speaks = useSyncExternalStore(never, canSpeak, () => true);
  useEffect(() => () => void hush(), []);

  const quiet = () => { hush(); setAloud(null); };
  const leave = () => { quiet(); flush(); router.push(first && mode === 'read' ? '/' : '/stories'); router.refresh(); };
  const listenFrom = (from: number) => {
    if (aloud === from) return quiet();
    setAloud(from);
    speakAll(plain.slice(from), voice, learning, (i) => {
      setAloud(i === null ? null : from + i);
      if (i === null) return;
      const at = from + i;
      // The last one is as good as the end.
      const keep = at === plain.length - 1 ? 0 : at;
      setLeft(keep);
      if (keep) localStorage.setItem(place, String(keep));
      else localStorage.removeItem(place);
    });
  };
  const listen = () => (aloud !== null ? quiet() : listenFrom(left < plain.length ? left : 0));
  const go = (next: typeof mode) => { quiet(); setMode(next); window.scrollTo(0, 0); };
  const questions = () => {
    // Read once its end was reached, whether the questions are answered or not.
    api('POST', `stories/${id}`, { do: 'read' }).catch(() => toast('This chapter wasn’t marked as read. Check that KiboWeb is still running.'));
    go('ask');
  };
  const done = (next: { right: number; of: number }, wrong: Missed[]) => {
    setResult(next);
    setMissed(wrong);
    api('POST', `stories/${id}`, { do: 'score', ...next }).catch(() => {});
    go('end');
  };
  const readNext = () => {
    if (later) return router.push(`/story/${later.id}`);
    api('POST', 'stories', { do: 'write', sooner: true }).then(() => { router.push('/stories'); router.refresh(); }, () => toast('The next chapter couldn’t be started. Try again.'));
  };
  useKeys(mode === 'ask' ? {} : { Escape: leave, Enter: mode === 'read' ? (reached ? questions : () => window.scrollBy({ top: innerHeight * 0.8, behavior: 'smooth' })) : leave });

  if (mode === 'ask') return <Questions path={`stories/${id}/check`} chapter={data} story={story} provider={provider} onBack={() => go('read')} onDone={done} />;
  if (mode === 'end') {
    const over = number === total;
    return (
      <main className="fin nofoot told" data-not-study="">
        {over && total > 1 && first && <Confetti />}
        <h1>{over && total > 1 ? <>You finished “<span lang={learning}>{title}</span>”</> : result ? `${result.right} of ${result.of} right` : 'Chapter read'}</h1>
        <p className="muted mt-2">{over && total > 1 && result ? `${result.right} of ${result.of} right in the last chapter. ` : ''}{over ? 'The story is on your shelf now.' : later ? '' : `Chapter ${number + 1} comes tomorrow.`}</p>
        <MissedList missed={missed} story={story} />
        <Met words={data.words} story={story} />
        <div className="acts">
          {!over && <Button type="button" variant="secondary" size="lg" onClick={readNext}>{later ? `Read chapter ${number + 1}` : 'Don’t wait, read it now'}</Button>}
          <Button type="button" size="lg" autoFocus onClick={leave}>Done<Key>Enter</Key></Button>
        </div>
      </main>
    );
  }
  return (
    <div className="nofoot reader">
      <header className="top">
        <Button type="button" variant="ghost" aria-label="Close" onClick={leave}><Icon name="x" /><span className="t">Close</span><Key>Esc</Key></Button>
        <span className="sm muted num">{total > 1 && `Chapter ${number} of ${total}`}</span>
        {speaks ? <Button type="button" variant="ghost" aria-label={aloud !== null ? 'Stop' : left ? 'Go on listening' : 'Listen'} onClick={listen}><Icon name="sound" /><span className="t">{aloud !== null ? 'Stop' : left ? 'Go on listening' : 'Listen'}</span></Button> : <span />}
      </header>
      <main lang={learning}>
        {story.cover && number === 1 && <Book genre={story.genre} cover={story.cover} />}
        <h1>{title}</h1>
        {total > 1 && <h2>{data.heading}</h2>}
        <p className="tags" lang="en"><GenreBadge genre={story.genre} /></p>
        <Tale chapter={data} learning={learning} at={aloud} {...(speaks ? { onHear: listenFrom } : {})} />
        <div className="acts" lang="en" ref={last}>
          {earlier && <Link className={buttonVariants({ variant: 'ghost', size: 'lg' })} href={`/story/${earlier.id}`}>Chapter {number - 1}</Link>}
          {later?.read && <Link className={buttonVariants({ variant: 'ghost', size: 'lg' })} href={`/story/${later.id}`}>Chapter {number + 1}</Link>}
          <Button type="button" size="lg" onClick={questions}>{score ? 'Answer the questions again' : 'Answer the questions'}<Key>Enter</Key></Button>
        </div>
      </main>
    </div>
  );
}

function Met({ words, story: { native, learning } }: { words: StoryWord[]; story: Story }) {
  if (!words.length) return null;
  return (
    <section className="met">
      <h2>Your words in it</h2>
      <ul className="rows">
        {words.map((w) => {
          const line = <><b lang={learning}><Frame term={w.term} /></b><Own still native={native} className="muted">{w.native}</Own></>;
          return <li key={w.term}>{w.cardId ? <Link href={`/words/${w.cardId}`} prefetch={false}>{line}</Link> : <div>{line}</div>}</li>;
        })}
      </ul>
    </section>
  );
}
