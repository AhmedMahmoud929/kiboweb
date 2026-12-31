'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { watchLink } from '@/lib/client/youtube';
import type { EpisodeQuiz, EpisodeState, ProviderId } from '@/lib/contract';
import { askedAs } from '@/lib/core/episodes';
import type { Learning, Native } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { WATCHING_COOKIE, type Watching } from '@/lib/core/watching';
import { portionsOf, type Portion } from '@/lib/core/shows';
import { isSquare } from '@/lib/core/pictures';
import { SERIES_INFO } from '@/lib/core/series';
import { SOURCE_INFO } from '@/lib/core/sources';
import { Gap, Hear, Key, Own, Segmented, Trouble } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { MissedList, Questions, type Missed } from '../stories/questions';
import { FromEpisode } from './from';
import { Lines } from './lines';
import { Marks } from './marks';
import { One } from './one';
import { Speed, useSpeedKey } from './speed';
import { useHold } from './use-hold';
import { usePlayer, type VideoPlayer } from './use-player';
import { Where } from './where';
import { clockTime, TOPIC_NAMES } from './words';

const POLL_MS = 1500;
const SAVE_MS = 15_000;
/** Watched, although the goodbye was left out. */
const NEARLY = 0.92;
/** Going back this soon after a sentence began means the one before it. */
const JUST = 1.5;
/** Seconds moved at once where nothing tells when a sentence begins. */
const JUMP = 10;

/** One episode: watch it with its text, answer a few questions, then take its words and structures along. */
export function EpisodePage(props: { initial: EpisodeState; watching: Watching; provider: ProviderId; /** Someone came for its questions. */ ask: boolean }) {
  return <FromEpisode value={props.initial.episode.id}><Watch {...props} /></FromEpisode>;
}

function Watch({ initial, watching, provider, ask }: { initial: EpisodeState; watching: Watching; provider: ProviderId; ask: boolean }) {
  const router = useRouter();
  const { toast, native } = useShell();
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
  const { id, lines, seconds, audio, source } = episode;
  const { learning, rough, note } = SOURCE_INFO[source];
  const path = `library/${id}`;
  const watched = useRef(episode.watchedAt !== null);
  const [finished, setFinished] = useState(episode.watchedAt !== null);
  const [first] = useState(episode.at < seconds * NEARLY ? episode.at : 0);

  const act = useCallback((body: { do: string }) => api<EpisodeState>('POST', path, body), [path]);
  const setWatched = useCallback(() => { if (watched.current) return; watched.current = true; setFinished(true); act({ do: 'watched' }).catch(() => { watched.current = false; setFinished(false); }); }, [act]);
  const [ended, setEnded] = useState(false);
  const [missed, setMissed] = useState<Missed[]>([]);
  const player = usePlayer(id, first, ways.pace, () => { setWatched(); setEnded(true); }, { audio });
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

  useEffect(() => { if (playing) { setEnded(false); setRest(null); } }, [playing]);
  const hold = useHold(player);
  const [stars, setStars] = useState<ReadonlySet<number>>(new Set(episode.stars));
  const star = (line: number) => {
    const next = new Set(stars);
    if (!next.delete(line)) next.add(line);
    setStars(next);
    api('POST', path, { do: 'stars', stars: [...next].sort((a, b) => a - b) }).catch((e: unknown) => toast(messageOf(e)));
  };

  const timed = lines?.some((l) => l.to > 0) ?? false;
  const now = useMemo(() => (timed && lines && video !== 'poster' ? lines.findLastIndex((l) => l.from <= time + 0.15) : -1), [timed, lines, time, video]);
  const parts = useMemo(() => portionsOf(seconds, lines), [seconds, lines]);
  /** The part of a long episode that was just heard to its end: a good place to rest. Without times, it would stop in the middle of a sentence. */
  const [rest, setRest] = useState<number | null>(null);
  const before = useRef(first);
  useEffect(() => {
    const at = parts.findIndex((p) => before.current < p.to && time >= p.to);
    const passed = time - before.current < 1;
    before.current = time;
    if (!timed || !playing || !passed || at < 0 || at === parts.length - 1 || ways.view === 'one') return;
    pause();
    setRest(at);
  }, [time, timed, playing, parts, ways.view, pause]);
  const terms = useMemo(() => mine.map((w) => w.term), [mine]);
  const chapter = useMemo(() => (quiz && lines ? askedAs(episode.name, lines, quiz, mine, learning) : null), [quiz, lines, mine, episode.name, learning]);

  const leave = () => { pause(); hush(); flush(); router.push('/library'); router.refresh(); };
  const step = (by: -1 | 0 | 1) => {
    if (video !== 'ready') return;
    if (audio !== null && !timed) return seek(Math.max(0, Math.min(seconds - 1, time + (by || -1) * JUMP)));
    if (!lines || !timed) return;
    const back = by === -1 && time - (lines[now]?.from ?? 0) > JUST ? 0 : by;
    const line = lines[Math.max(0, Math.min(lines.length - 1, now + back))];
    if (line) seek(line.from);
  };
  const back = audio !== null && !timed ? `${JUMP} seconds back` : 'Sentence back';
  const toggle = () => (playing ? pause() : play());
  const setPace = (pace: number) => change({ pace });
  const changePace = useSpeedKey(ways.pace, setPace);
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
  // They are made from the text, so they wait until it is here. Without it, the page itself says what to do.
  const came = useRef(ask);
  useEffect(() => {
    if (!came.current || text === 'getting') return;
    came.current = false;
    window.history.replaceState(null, '', `/episode/${id}`);
    if (lines) questions();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, lines, id]);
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
    return <Questions path={`${path}/check`} chapter={chapter} story={{ learning, native }} noun="episode" look={<Lines lines={lines} learning={learning} terms={terms} now={-1} onPlay={null} />}
      where={(asked) => <Where episode={episode} lines={lines} asked={asked} learning={learning} native={native} terms={terms} provider={provider} />} provider={provider} onBack={() => setMode('watch')} onDone={done} />;
  if (mode === 'end' && quiz) return <End episode={episode} learning={learning} quiz={quiz} score={score} missed={missed} native={native} onBack={() => setMode('watch')} onStructures={structures} onLeave={leave} />;
  const problem = stopped && problemOf(stopped.reason, stopped.provider);
  if (mode === 'wait')
    return (
      <main className="fin nofoot" data-not-study="">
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
        <div className="at-end">
          {finished && lines && <Button type="button" variant="secondary" aria-label={score ? 'Answer the questions again' : 'Answer the questions'} onClick={questions}><Icon name="riddle" /><span className="t">Questions</span></Button>}
          {lines && <Button type="button" variant="ghost" aria-pressed={hidden} aria-label={hidden ? 'Show the text' : 'Hide the text'} onClick={() => setHidden(!hidden)}><Icon name={hidden ? 'show' : 'hide'} /><span className="t">{hidden ? 'Show the text' : 'Hide the text'}</span><Key>H</Key></Button>}
        </div>
      </header>
      <main className={one ? 'one' : hidden ? 'alone-in' : undefined}>
        <div className="film">
          {audio !== null ? (
            <Sound episode={episode} player={player} parts={parts} rest={rest} ended={ended} first={first} canAsk={lines !== null} onToggle={toggle} onQuestions={questions} />
          ) : <div className="screen">
            <div ref={box} hidden={video === 'failed'} />
            {video === 'poster' && (
              <button type="button" className="poster" onClick={play} aria-label={first ? 'Go on watching' : 'Play the episode'}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={episode.image} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /><span><Icon name="play" /></span>
              </button>
            )}
            {ended && (
              <div className="over-film" role="status">
                <h2>You watched it. What did you catch?</h2>
                <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={() => { setEnded(false); seek(0); }}><Icon name="retry" />Watch again</Button><Button type="button" size="lg" disabled={!lines} onClick={questions}>Answer the questions</Button></div>
              </div>
            )}
            {video === 'failed' && <div className="no-film"><p>This video can’t be played here. YouTube can’t be reached, or its owner doesn’t allow it.</p><a className={buttonVariants({ variant: 'secondary' })} href={watchLink(id, time)} target="_blank" rel="noreferrer"><Icon name="play" />Open it on YouTube</a></div>}
          </div>}
          {one ? <One id={id} path={path} learning={learning} lines={lines} terms={terms} player={player} ways={ways} onWays={change} hidden={hidden} stars={stars} onStar={star} onQuestions={questions} onHold={hold} onLeave={leave} /> : <div className="keys">
            <Button type="button" variant="secondary" disabled={video === 'loading' || video === 'failed'} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : 'Play'}<Key>Space</Key></Button>
            <Button type="button" variant="ghost" disabled={(!timed && audio === null) || video !== 'ready'} aria-label={back} onClick={() => step(-1)}><Icon name="left" /><span className="t">{back}</span><Key>←</Key></Button>
            <Speed pace={ways.pace} onChange={setPace} disabled={video !== 'ready'} />
          </div>}
          <h1 lang={learning}>{episode.name}</h1>
          <p className="sm muted mt-1">{[episode.series ? SERIES_INFO[episode.series].name : SOURCE_INFO[source].name, episode.topic && TOPIC_NAMES[episode.topic], episode.speaker && `By ${episode.speaker}`, quiz && `${quiz.level} level`].filter(Boolean).join(', ')}</p>
          {episode.about && <p className="mt-3 about-it" lang={learning}>{episode.about}</p>}
          {audio !== null && lines && (rough || !timed) && <p className="mt-3 sm muted">{rough ? 'This text was written by a machine, so some words can be wrong.' : 'This text comes without times, so it doesn’t follow the voice.'}</p>}
          {note && timed && <p className="mt-3 sm muted">{note}</p>}
          {mine.length > 0 && <p className="mt-3 sm"><b className="font-medium">{count(mine.length, 'word')} you’re learning</b> <span className="muted">{mine.length === 1 ? 'is' : 'are'} said in it: <span lang={learning}>{mine.slice(0, 8).map((w) => w.term).join(', ')}</span></span></p>}
          <div className="acts">
            <Button type="button" variant={ended ? 'secondary' : 'default'} size="lg" disabled={!lines} onClick={questions}>{score ? 'Answer the questions again' : 'Answer the questions'}</Button>
            <Button type="button" variant="secondary" size="lg" disabled={!lines} onClick={structures}><Icon name="blocks" />{episode.textId ? 'Its structures' : 'Find its structures'}</Button>
          </div>
          <div className="did">
            <Marks id={id} finished={finished} shadowed={state.shadowed === 'done'} onFinished={(on) => { watched.current = on; setFinished(on); }} />
            <Link className={buttonVariants({ variant: 'ghost' })} href={`/library/${id}`} prefetch={false} onClick={() => { pause(); hush(); flush(); }}><Icon name="flag" />What you did with it</Link>
          </div>
        </div>
        {!hidden && !one && (
          <section className="said-in" aria-label="What is said">
            {lines ? <Lines lines={lines} learning={learning} parts={parts} terms={terms} now={now} onPlay={timed && video !== 'failed' ? seek : null} onWord={hold} />
              : text === 'getting' ? <div role="status" className="waiting-for"><span className="sr">Getting the text</span>{[90, 70, 85, 60, 80, 75].map((w, i) => <Gap key={i} w={`${w}%`} h={20} mt={i ? 22 : 0} />)}</div>
              : <Paste id={id} learning={learning} sound={audio !== null} page={episode.page} onAgain={() => act({ do: 'again' }).then(setState, () => {})} onText={(next) => setState(next)} />}
          </section>
        )}
      </main>
    </div>
  );
}

/** An episode that is only heard: its picture, where it is, and its parts when it is long. */
function Sound({ episode: { image, seconds, name }, player: { state, playing, time, seek }, parts, rest, ended, first, canAsk, onToggle, onQuestions }: {
  episode: EpisodeState['episode']; player: VideoPlayer; parts: Portion[]; /** The part that has just ended. */ rest: number | null; ended: boolean; first: number; canAsk: boolean; onToggle: () => void; onQuestions: () => void;
}) {
  /** Where the learner is dragging to. */
  const [drag, setDrag] = useState<number | null>(null);
  const at = drag ?? time;
  const part = parts.findLastIndex((p) => p.from <= at + 0.15);
  const next = rest === null ? undefined : parts[rest + 1];
  if (ended || next)
    return (
      <div className="screen sound over" role="status">
        <h2>{next ? `Part ${(rest ?? 0) + 1} of ${parts.length} done` : 'You heard it all. What did you catch?'}</h2>
        <div className="acts">
          <Button type="button" variant="secondary" size="lg" onClick={() => seek(next ? parts[rest ?? 0]?.from ?? 0 : 0)}><Icon name="retry" />Hear it again</Button>
          {next ? <Button type="button" size="lg" autoFocus onClick={() => seek(next.from)}>Go on with part {(rest ?? 0) + 2}</Button> : <Button type="button" size="lg" disabled={!canAsk} onClick={onQuestions}>Answer the questions</Button>}
        </div>
      </div>
    );
  return (
    <div className="screen sound">
      <button type="button" className={isSquare(image) ? 'poster' : 'poster wide'} onClick={onToggle} disabled={state === 'loading' || state === 'failed'} aria-label={playing ? 'Pause' : first && state === 'poster' ? 'Go on listening' : 'Play the episode'}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /><span>{state === 'loading' ? <span className="spin" /> : <Icon name={playing ? 'pause' : 'play'} />}</span>
      </button>
      <div className="where">
        {state === 'failed' ? <p role="status">This episode can’t be played now. Check your connection, then open it again.</p> : (
          <>
            <Slider aria-label={`Place in ${name}`} aria-valuetext={`${clockTime(at)} of ${clockTime(seconds)}`} value={[Math.min(at, seconds)]} max={seconds} step={1} disabled={state === 'loading'}
              onValueChange={([to]) => setDrag(to ?? 0)} onValueCommit={([to]) => { setDrag(null); seek(to ?? 0); }} />
            <p className="sm muted num"><span>{clockTime(at)}</span><span>{clockTime(seconds)}</span></p>
          </>
        )}
        {parts.length > 0 && state !== 'failed' && <Segmented label="Parts" className="parts" value={part} options={parts.map((_, i) => ({ value: i, label: i === part ? `Part ${i + 1}` : i + 1 }))} onChange={(i) => seek(parts[i]?.from ?? 0)} />}
      </div>
    </div>
  );
}

/** When no source gave the text, the learner can bring it. */
function Paste({ id, learning, sound, page, onAgain, onText }: { id: string; learning: Learning; sound: boolean; page: string | null; onAgain: () => void; onText: (state: EpisodeState) => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const use = () => void api<EpisodeState>('POST', `library/${id}`, { do: 'paste', text: typed }).then(onText, (e: unknown) => setError(messageOf(e)));
  return (
    <div className="bring">
      <h2>The text didn’t arrive</h2>
      {sound ? <p className="sm muted">You can still listen. {page ? <>To read along, <a href={page} target="_blank" rel="noreferrer">open the episode’s page</a>, and if it has the text, copy it here.</> : 'If you have the text, paste it here.'}</p> : <p className="sm muted">You can still watch. To read along, {page && <><a href={page} target="_blank" rel="noreferrer">open the episode’s page</a> and copy its transcript, or </>}<a href={watchLink(id)} target="_blank" rel="noreferrer">open it on YouTube</a>, choose Show transcript in the description and copy it here.</p>}
      <Textarea aria-label="Transcript" lang={learning} dir="ltr" spellCheck={false} rows={8} placeholder="Paste the transcript here" value={typed} onChange={(e) => { setTyped(e.target.value); setError(''); }} />
      {error && <p className="sm err" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="button" disabled={!typed.trim()} onClick={use}>Use this text</Button><Button type="button" variant="ghost" onClick={onAgain}><Icon name="retry" />Try to get it again</Button></div>
    </div>
  );
}

/** What stays from an episode: how it went, its words, and its structures. */
function End({ episode, learning, quiz, score, missed, native, onBack, onStructures, onLeave }: { episode: EpisodeState['episode']; learning: Learning; quiz: EpisodeQuiz; score: EpisodeState['episode']['score']; missed: Missed[]; native: Native; onBack: () => void; onStructures: () => void; onLeave: () => void }) {
  const { toast, refreshBatch } = useShell();
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const add = async (words: EpisodeQuiz['words']) => {
    try {
      for (const w of words) await api('POST', 'words', { word: w.term, context: w.line.slice(0, 200), episode: episode.id });
      setAdded(new Set([...added, ...words.map((w) => w.term)]));
      refreshBatch();
    } catch (e) {
      toast(messageOf(e));
    }
  };
  const left = quiz.words.filter((w) => !added.has(w.term));
  useKeys({ Escape: onLeave });
  return (
    <main className="fin nofoot told" data-not-study="">
      <h1>{score ? `${score.right} of ${score.of} right` : 'Episode done'}</h1>
      <p className="muted mt-2" lang={learning}>{episode.name}</p>
      <MissedList missed={missed} story={{ learning, native }} />
      <section className="met take">
        <div className="t"><h2>Words worth keeping</h2>{left.length > 1 && <Button type="button" variant="ghost" onClick={() => void add(left)}><Icon name="plus" />Add all</Button>}</div>
        <ul>
          {quiz.words.map((w) => (
            <li key={w.term}>
              <div><b lang={learning}>{w.term}</b><Hear text={w.term} label={`Hear ${w.term}`} learning={learning} /><Own native={native} className="muted">{w.native}</Own></div>
              {added.has(w.term) ? <span className="standing on"><Icon name="check" />Added</span> : <Button type="button" variant="secondary" aria-label={`Add ${w.term}`} onClick={() => void add([w])}><Icon name="plus" />Add</Button>}
            </li>
          ))}
        </ul>
        {added.size > 0 && <p className="sm muted mt-3" role="status">The cards are being made. They wait on <Link href="/">Today</Link> for your check.</p>}
      </section>
      <div className="acts">
        <Button type="button" variant="ghost" size="lg" onClick={onBack}>Back to the episode</Button>
        <Link className={buttonVariants({ variant: 'ghost', size: 'lg' })} href={`/library/${episode.id}`} prefetch={false}>What you did with it</Link>
        <Button type="button" variant="secondary" size="lg" onClick={onLeave}>Done<Key>Esc</Key></Button>
        <Button type="button" size="lg" onClick={onStructures}><Icon name="blocks" />Practise its structures</Button>
      </div>
    </main>
  );
}
