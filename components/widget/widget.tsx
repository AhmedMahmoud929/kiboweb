'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { WidgetNow, WidgetWord } from '@/lib/widget';
import { altOf, Bar, Hear, Own } from '../common';
import { Flame } from '../goals/flame';
import { isDone, leftToday, TASK } from '../goals/words';
import { Icon } from '../icon';

/** The program around the page. In a browser there is none. */
type Host = { postMessage: (message: { type: 'height'; value: number } | { type: 'menu' | 'hide' | 'offline' }) => void };
const host = (): Host | undefined => (window as { chrome?: { webview?: Host } }).chrome?.webview;

const EVERY = 30_000;
const FOLDED = 'widget-folded';

export function Widget({ initial }: { initial: WidgetNow | null }) {
  const [now, setNow] = useState(initial);
  const [folded, setFolded] = useState(false);
  const box = useRef<HTMLElement>(null);

  const refresh = useCallback(() => void api<{ now: WidgetNow | null }>('GET', 'widget').then((r) => setNow(r.now), () => host()?.postMessage({ type: 'offline' })), []);
  useEffect(() => {
    const timer = setInterval(refresh, EVERY);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [refresh]);

  useEffect(() => setFolded(localStorage.getItem(FOLDED) === '1'), []);
  const fold = () => { setFolded(!folded); localStorage.setItem(FOLDED, folded ? '0' : '1'); };

  // The window is as high as what it shows.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const tell = () => host()?.postMessage({ type: 'height', value: Math.ceil(el.getBoundingClientRect().height) });
    const watcher = new ResizeObserver(tell);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  const streak = now?.streak;
  return (
    <main className="widget" ref={box} onContextMenu={(e) => { if (host()) { e.preventDefault(); host()?.postMessage({ type: 'menu' }); } }}>
      <header>
        <Flame count={streak?.count ?? 0} lit={now?.today.done} frozen={streak?.frozen} />
        <div className="said">
          <h1>{streak?.count ? <><b className="num">{streak.count}</b> {streak.frozen ? 'days, frozen' : 'day streak'}</> : 'KiboWeb'}</h1>
          <p>{now ? lineOf(now) : 'Finish the setup first.'}</p>
        </div>
        <div className="tools">
          <Button type="button" variant="ghost" size="icon" aria-label={folded ? 'Show all' : 'Show less'} title={folded ? 'Show all' : 'Show less'} aria-expanded={!folded} onClick={fold}><span className={folded ? 'turn' : 'turn up'}><Icon name="down" /></span></Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Widget options" title="Options" aria-haspopup="menu" onClick={() => host()?.postMessage({ type: 'menu' })}><Icon name="sliders" /></Button>
        </div>
      </header>
      {!folded && now && now.tasks.length > 0 && <Goals tasks={now.tasks} />}
      {!folded && now && now.words.length > 0 && <Word words={now.words} />}
      {!folded && <Go now={now} />}
    </main>
  );
}

function lineOf({ streak, today }: WidgetNow): string {
  if (today.done) return 'Today counts.';
  return `${leftToday(today)} ${streak.count ? 'today' : 'start a streak'}`;
}

function Goals({ tasks }: { tasks: WidgetNow['tasks'] }) {
  return (
    <ul aria-label="Today’s goals">
      {tasks.map((t) => {
        const { icon, text } = TASK[t.kind];
        const done = isDone(t);
        const said = text(t.target || t.asked);
        // A tick means done, so the goal that has one as its icon gets a star.
        return (
          <li key={t.kind} className={done ? 'done' : undefined}>
            <span className="sign"><Icon name={done && t.target ? 'check' : icon === 'check' ? 'star' : icon} /></span>
            <span className="what">{said}{!done && <Bar label={said} value={t.now} max={t.target} />}</span>
            <span className="num muted">{!t.target ? 'None due' : done ? 'Done' : `${t.now}/${t.target}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** A word met before: first what it means, then the word. Nothing is graded. */
function Word({ words }: { words: WidgetWord[] }) {
  // Kept by its id: the list changes while the word is on the screen.
  const [id, setId] = useState(words[0]?.id);
  const [shown, setShown] = useState(false);
  const at = Math.max(0, words.findIndex((w) => w.id === id));
  const word = words[at];
  if (!word) return null;
  const next = () => { setId(words[(at + 1) % words.length]?.id); setShown(false); };
  return (
    <section className="word" aria-label="A word to remember">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {word.image && <img key={word.image.url} src={word.image.url} alt={altOf(word.image, word.term)} />}
      <div className="text">
        <Own still native={word.meaningIn} className="meaning">{word.meaning}</Own>
        {shown
          ? <p className="term" aria-live="polite"><a href={`/words/${word.id}`} target="_blank" rel="noreferrer" lang={word.learning}>{word.term}</a></p>
          : <p className="muted asks">Do you remember the word?</p>}
      </div>
      <div className="acts">
        {shown ? <Hear text={word.term} label={`Hear ${word.term}`} learning={word.learning} /> : <Button type="button" variant="secondary" onClick={() => setShown(true)}><Icon name="show" />Show word</Button>}
        {words.length > 1 && <Button type="button" variant="ghost" onClick={next}>Next<Icon name="right" /></Button>}
      </div>
    </section>
  );
}

function Go({ now }: { now: WidgetNow | null }) {
  const [href, text] = !now ? ['/welcome', 'Open KiboWeb'] : now.due ? ['/review', `Review ${count(now.due, 'word')}`] : !now.total ? ['/add', 'Add words'] : ['/', 'Open KiboWeb'];
  return (
    <footer>
      <a className={buttonVariants()} href={href} target="_blank" rel="noreferrer">{text}{now && now.due > 0 && <span className="key num">{count(now.minutes, 'min', 'min')}</span>}</a>
      {now && now.due > 0 && <a className={buttonVariants({ variant: 'secondary' })} href="/" target="_blank" rel="noreferrer">Open</a>}
    </footer>
  );
}
