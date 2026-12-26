'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { watchLink } from '@/lib/client/youtube';
import type { EpisodeQuiz, EpisodeState, ProviderId } from '@/lib/contract';
import { askedAs } from '@/lib/core/episodes';
import type { Native } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { WATCHING_COOKIE, type Watching } from '@/lib/core/watching';
import { photoOf } from '@/lib/core/pictures';
import { Gap, Hear, Key, Own, Segmented, Trouble } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { MissedList, Questions, type Missed } from '../stories/questions';
import { Lines } from './lines';
import { One } from './one';
import { usePlayer } from './use-player';
import { SOURCE_NAMES, TOPIC_NAMES } from './words';

const POLL_MS = 1500;
const SAVE_MS = 15_000;
/** Watched, although the goodbye was left out. */
const NEARLY = 0.92;
const SLOW = 0.75;
/** Going back this soon after a sentence began means the one before it. */
const JUST = 1.5;

/** One episode: watch it with its text, answer a few questions, then take its words and structures along. */
export function EpisodePage({ initial, watching, provider }: { initial: EpisodeState; watching: Watching; provider: ProviderId }) {
  const router = useRouter();
  const { toast, learning, native } = useShell();
  const [state, setState] = useState(initial);
  const [mode, setMode] = useState<'watch' | 'wait' | 'ask' | 'end'>('watch');
  const [score, setScore] = useState(initial.episode.score);
  const [hidden, setHidden] = useState(false);
  const [ways, setWays] = useState(watching);
  const change = (some: Partial<Watching>) => {
    const next = { ...ways, ...some };
    setWays(next);
    // A cookie, so that the server already sends the right view.
    document.cookie = `${WATCHING_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
  };
  const { episode, quiz, mine, text, writing, stopped } = state;
  const { id, lines, seconds } = episode;
  const path = `library/${id}`;
  const watched = useRef(episode.watchedAt !== null);
  const [first] = useState(episode.at < seconds * NEARLY ? episode.at : 0);

  const act = useCallback((body: { do: string }) => api<EpisodeState>('POST', path, body), [path]);
  const setWatched = useCallback(() => { if (watched.current) return; watched.current = true; act({ do: 'watched' }).catch(() => { watched.current = false; }); }, [act]);
  const [ended, setEnded] = useState(false);
  const [missed, setMissed] = useState<Missed[]>([]);
  const player = usePlayer(id, first, ways.pace, () => { setWatched(); setEnded(true); });
  const { box, state: video, playing, time, play, pause, seek, free } = player;

  const busy = text === 'getting' || writing;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void api<EpisodeState>('GET', path).then(setState, () => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [busy, path]);
  // The questions are written while the learner watches.
  const wanted = video !== 'poster' && text === 'ready' && !quiz && !writing && !stopped;
  useEffect(() => { if (wanted) void act({ do: 'ask' }).then(setState, () => {}); }, [wanted, act]);
  useEffect(() => { if (mode === 'wait' && quiz) setMode('ask'); }, [mode, quiz]);

  // The place is kept, so that the episode goes on there next time.
  const place = useRef(0);
  useEffect(() => { place.current = time; if (time > seconds * NEARLY) setWatched(); }, [time, seconds, setWatched]);
  useEffect(() => {
    if (!playing) return;
    const save = () => { if (!watched.current) act({ do: 'at', at: place.current } as { do: string }).catch(() => {}); };
    const timer = setInterval(save, SAVE_MS);
    return () => { clearInterval(timer); save(); };
  }, [playing, act]);

  useEffect(() => { if (playing) setEnded(false); }, [playing]);
  /** Stops for a word or a translation, and goes on once it is closed. */
  const held = useRef<ReturnType<typeof setInterval> | null>(null);
  const hold = () => {
    if (!playing || held.current) return;
    pause();
    let opened = false;
    let looks = 0;
    held.current = setInterval(() => {
      const open = document.querySelector('[data-layer]') !== null;
      opened ||= open;
      // Nothing opened: then there is nothing to wait for either.
      if (open || (!opened && ++looks < 5)) return;
      if (held.current) clearInterval(held.current);
      held.current = null;
      play();
    }, 200);
  };
  useEffect(() => () => { if (held.current) clearInterval(held.current); }, []);
  const [stars, setStars] = useState<ReadonlySet<number>>(new Set(episode.stars));
  const star = (line: number) => {
    const next = new Set(stars);
    if (!next.delete(line)) next.add(line);
    setStars(next);
    api('POST', path, { do: 'stars', stars: [...next].sort((a, b) => a - b) }).catch((e: unknown) => toast(messageOf(e)));
  };

  const timed = lines?.some((l) => l.to > 0) ?? false;
  const now = useMemo(() => (timed && lines && video !== 'poster' ? lines.findLastIndex((l) => l.from <= time + 0.15) : -1), [timed, lines, time, video]);
  const terms = useMemo(() => mine.map((w) => w.term), [mine]);
  const chapter = useMemo(() => (quiz && lines ? askedAs(episode.name, lines, quiz, mine) : null), [quiz, lines, mine, episode.name]);

  const leave = () => { pause(); hush(); flush(); router.push('/library'); router.refresh(); };
  const step = (by: -1 | 0 | 1) => {
    if (!lines || !timed || video !== 'ready') return;
    const back = by === -1 && time - (lines[now]?.from ?? 0) > JUST ? 0 : by;
    const line = lines[Math.max(0, Math.min(lines.length - 1, now + back))];
    if (line) seek(line.from);
  };
  const toggle = () => (playing ? pause() : play());
  const slow = ways.pace < 1;
  const changePace = () => change({ pace: slow ? 1 : SLOW });
  const one = ways.view === 'one' && lines !== null;
  const show = (view: Watching['view']) => {
    free();
    change({ view });
    // The arrows go through the sentences from here, not through the switch.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const questions = () => {
    pause();
    window.scrollTo(0, 0);
    if (quiz) return setMode('ask');
    if (!writing) void act({ do: 'ask' }).then(setState, (e: unknown) => toast(messageOf(e)));
    setMode('wait');
  };
  const structures = () => void api<{ id: string }>('POST', path, { do: 'structures' }).then(({ id: at }) => { pause(); router.push(`/structures/${at}`); }, (e: unknown) => toast(messageOf(e)));
  const done = (result: { right: number; of: number }, wrong: Missed[]) => {
    setMissed(wrong);
    setScore(result);
    setWatched();
    api('POST', path, { do: 'score', ...result }).catch(() => {});
    setMode('end');
    window.scrollTo(0, 0);
  };
  const common = { KeyH: () => setHidden(!hidden), KeyV: lines && (() => show(one ? 'text' : 'one')) };
  useKeys(mode === 'watch' ? (one ? common : { ...common, Escape: leave, Space: toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1), KeyR: () => step(0), KeyS: changePace }) : mode === 'wait' ? { Escape: () => setMode('watch') } : {});

  if (mode === 'ask' && chapter && lines)
    return <Questions path={`${path}/check`} chapter={chapter} story={{ learning, native }} noun="episode" look={<Lines lines={lines} terms={terms} now={-1} onPlay={null} />} provider={provider} onBack={() => setMode('watch')} onDone={done} />;
  if (mode === 'end' && quiz) return <End episode={episode} quiz={quiz} score={score} missed={missed} native={native} onBack={() => setMode('watch')} onStructures={structures} onLeave={leave} />;
  const problem = stopped && problemOf(stopped.reason, stopped.provider);
  if (mode === 'wait')
    return (
      <main className="fin nofoot">
        {problem ? (
          <><Trouble {...problem} /><div className="acts"><Button type="button" variant="secondary" size="lg" onClick={() => setMode('watch')}>Back to the episode</Button><Button type="button" size="lg" onClick={() => void act({ do: 'ask' }).then(setState, () => {})}><Icon name="retry" />Try again</Button></div></>
        ) : (
          <><span className="spin big-spin" aria-hidden="true" /><h1 className="mt-6" role="status">Writing your questions</h1><p className="muted mt-2">They are made from this episode, and take about half a minute.</p><div className="acts"><Button type="button" variant="secondary" size="lg" onClick={() => setMode('watch')}>Back to the episode<Key>Esc</Key></Button></div></>
        )}
      </main>
    );

  return (
    <div className="nofoot episode">
      <header className="top">
        <Button type="button" variant="ghost" aria-label="Close" onClick={leave}><Icon name="x" /><span className="t">Close</span><Key>Esc</Key></Button>
        {lines ? <Segmented label="What to show" className="views" value={one ? 'one' : 'text'} options={[{ value: 'text', label: 'Full text' }, { value: 'one', label: 'One by one' }]} onChange={show} /> : <span />}
        {lines ? <Button type="button" variant="ghost" aria-pressed={hidden} aria-label={hidden ? 'Show the text' : 'Hide the text'} onClick={() => setHidden(!hidden)}><Icon name={hidden ? 'show' : 'hide'} /><span className="t">{hidden ? 'Show the text' : 'Hide the text'}</span><Key>H</Key></Button> : <span />}
      </header>
      <main className={one ? 'one' : hidden ? 'alone-in' : undefined}>
        <div className="film">
          <div className="screen">
            <div ref={box} hidden={video === 'failed'} />
            {video === 'poster' && (
              <button type="button" className="poster" onClick={play} aria-label={first ? 'Go on watching' : 'Play the episode'}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoOf(id)} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /><span><Icon name="play" /></span>
              </button>
            )}
            {ended && (
              <div className="over-film" role="status">
                <h2>You watched it. What did you catch?</h2>
                <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={() => { setEnded(false); seek(0); }}><Icon name="retry" />Watch again</Button><Button type="button" size="lg" disabled={!lines} onClick={questions}>Answer the questions</Button></div>
              </div>
            )}
            {video === 'failed' && <div className="no-film"><p>This video can’t be played here. YouTube can’t be reached, or its owner doesn’t allow it.</p><a className={buttonVariants({ variant: 'secondary' })} href={watchLink(id, time)} target="_blank" rel="noreferrer"><Icon name="play" />Open it on YouTube</a></div>}
          </div>
          {one ? <One id={id} lines={lines} terms={terms} player={player} ways={ways} onWays={change} hidden={hidden} stars={stars} onStar={star} onQuestions={questions} onHold={hold} onLeave={leave} /> : <div className="keys">
            <Button type="button" variant="secondary" disabled={video === 'loading' || video === 'failed'} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : 'Play'}<Key>Space</Key></Button>
            <Button type="button" variant="ghost" disabled={!timed || video !== 'ready'} aria-label="Sentence back" onClick={() => step(-1)}><Icon name="left" /><span className="t">Sentence back</span><Key>←</Key></Button>
            <Button type="button" variant="ghost" disabled={video !== 'ready'} aria-pressed={slow} onClick={changePace}>{slow ? 'Normal speed' : 'Slower'}<Key>S</Key></Button>
          </div>}
          <h1 lang="en">{episode.name}</h1>
          <p className="sm muted mt-1">{[SOURCE_NAMES[episode.source], episode.topic && TOPIC_NAMES[episode.topic], episode.speaker && `By ${episode.speaker}`, quiz && `${quiz.level} level`].filter(Boolean).join(', ')}</p>
          {episode.about && <p className="mt-3 about-it" lang="en">{episode.about}</p>}
          {mine.length > 0 && <p className="mt-3 sm"><b className="font-medium">{count(mine.length, 'word')} you’re learning</b> <span className="muted">{mine.length === 1 ? 'is' : 'are'} said in it: <span lang="en">{mine.slice(0, 8).map((w) => w.term).join(', ')}</span></span></p>}
          <div className="acts">
            <Button type="button" variant={ended ? 'secondary' : 'default'} size="lg" disabled={!lines} onClick={questions}>{score ? 'Answer the questions again' : 'Answer the questions'}</Button>
            <Button type="button" variant="secondary" size="lg" disabled={!lines} onClick={structures}><Icon name="blocks" />{episode.textId ? 'Its structures' : 'Find its structures'}</Button>
          </div>
        </div>
        {!hidden && !one && (
          <section className="said-in" aria-label="What is said">
            {lines ? <Lines lines={lines} terms={terms} now={now} onPlay={timed && video !== 'failed' ? seek : null} onWord={hold} />
              : text === 'getting' ? <div role="status" className="waiting-for"><span className="sr">Getting the text</span>{[90, 70, 85, 60, 80, 75].map((w, i) => <Gap key={i} w={`${w}%`} h={20} mt={i ? 22 : 0} />)}</div>
              : <Paste id={id} page={episode.page} onAgain={() => act({ do: 'again' }).then(setState, () => {})} onText={(next) => setState(next)} />}
          </section>
        )}
      </main>
    </div>
  );
}

/** When no source gave the text, the learner can bring it. */
function Paste({ id, page, onAgain, onText }: { id: string; page: string | null; onAgain: () => void; onText: (state: EpisodeState) => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const use = () => void api<EpisodeState>('POST', `library/${id}`, { do: 'paste', text: typed }).then(onText, (e: unknown) => setError(messageOf(e)));
  return (
    <div className="bring">
      <h2>The text didn’t arrive</h2>
      <p className="sm muted">You can still watch. To read along, {page && <><a href={page} target="_blank" rel="noreferrer">open the episode’s page</a> and copy its transcript, or </>}<a href={watchLink(id)} target="_blank" rel="noreferrer">open it on YouTube</a>, choose Show transcript in the description and copy it here.</p>
      <Textarea aria-label="Transcript" lang="en" dir="ltr" spellCheck={false} rows={8} placeholder="Paste the transcript here" value={typed} onChange={(e) => { setTyped(e.target.value); setError(''); }} />
      {error && <p className="sm err" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="button" disabled={!typed.trim()} onClick={use}>Use this text</Button><Button type="button" variant="ghost" onClick={onAgain}><Icon name="retry" />Try to get it again</Button></div>
    </div>
  );
}

/** What stays from an episode: how it went, its words, and its structures. */
function End({ episode, quiz, score, missed, native, onBack, onStructures, onLeave }: { episode: EpisodeState['episode']; quiz: EpisodeQuiz; score: EpisodeState['episode']['score']; missed: Missed[]; native: Native; onBack: () => void; onStructures: () => void; onLeave: () => void }) {
  const { toast, refreshBatch } = useShell();
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const add = async (words: EpisodeQuiz['words']) => {
    try {
      for (const w of words) await api('POST', 'words', { word: w.term, context: w.line.slice(0, 200) });
      setAdded(new Set([...added, ...words.map((w) => w.term)]));
      refreshBatch();
    } catch (e) {
      toast(messageOf(e));
    }
  };
  const left = quiz.words.filter((w) => !added.has(w.term));
  useKeys({ Escape: onLeave });
  return (
    <main className="fin nofoot told">
      <h1>{score ? `${score.right} of ${score.of} right` : 'Episode done'}</h1>
      <p className="muted mt-2" lang="en">{episode.name}</p>
      <MissedList missed={missed} story={{ learning: 'en', native }} />
      <section className="met take">
        <div className="t"><h2>Words worth keeping</h2>{left.length > 1 && <Button type="button" variant="ghost" onClick={() => void add(left)}><Icon name="plus" />Add all</Button>}</div>
        <ul>
          {quiz.words.map((w) => (
            <li key={w.term}>
              <div><b lang="en">{w.term}</b><Hear text={w.term} label={`Hear ${w.term}`} learning="en" /><Own native={native} className="muted">{w.native}</Own></div>
              {added.has(w.term) ? <span className="standing on"><Icon name="check" />Added</span> : <Button type="button" variant="secondary" aria-label={`Add ${w.term}`} onClick={() => void add([w])}><Icon name="plus" />Add</Button>}
            </li>
          ))}
        </ul>
        {added.size > 0 && <p className="sm muted mt-3" role="status">The cards are being made. They wait on <Link href="/">Today</Link> for your check.</p>}
      </section>
      <div className="acts">
        <Button type="button" variant="ghost" size="lg" onClick={onBack}>Back to the episode</Button>
        <Button type="button" variant="secondary" size="lg" onClick={onLeave}>Done<Key>Esc</Key></Button>
        <Button type="button" size="lg" onClick={onStructures}><Icon name="blocks" />Practise its structures</Button>
      </div>
    </main>
  );
}
