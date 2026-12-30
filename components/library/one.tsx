'use client';
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api } from '@/lib/client/api';
import { MIC } from '@/lib/client/record';
import { useKeys } from '@/lib/client/use-keys';
import { canSpeak, hush, speakAll } from '@/lib/client/voice';
import type { Cue } from '@/lib/core/cues';
import { marked } from '@/lib/core/episodes';
import { nudged, phraseAt, phrasesOf, type Nudge } from '@/lib/core/phrases';
import type { Learning } from '@/lib/languages';
import type { Watching } from '@/lib/core/watching';
import { Key, Own, Segmented, Trouble } from '../common';
import { Icon, type IconName } from '../icon';
import { Bars } from '../review/listening';
import { asksMeaning, Sentence } from '../sentence';
import { useKnownTerms } from '../shell';
import { SpeedSlider, useSpeedKey } from './speed';
import { useMeanings } from './use-meanings';
import { useShadow, type Stage } from './use-shadow';
import type { VideoPlayer } from './use-player';

const STAGES: { stage: Stage; name: string; tell: string }[] = [
  { stage: 'listen', name: 'Listen', tell: 'Listen to the sentence.' },
  { stage: 'echo', name: 'Echo', tell: 'Hear it again in your head.' },
  { stage: 'speak', name: 'Speak', tell: 'Say it now, like the speaker.' },
  { stage: 'yours', name: 'You', tell: 'This is you.' },
];
const NUDGE = 0.2;
/** How many lines of a song are seen before and after the one being sung. */
const AROUND = 2;
/** A line of more letters is written smaller. */
const LONG = 46;
/** Heard again after its end was moved. */
const TAIL = 1.5;
/** About how long a spoken word takes, where no video tells it. */
const WORD_MS = 420;

const readNudges = (key: string): Record<string, Nudge> => {
  try {
    return JSON.parse((typeof window === 'undefined' ? null : localStorage.getItem(key)) ?? '{}') as Record<string, Nudge>;
  } catch {
    return {};
  }
};

/** The video with one sentence under it, to go through slowly or to shadow. */
export function One({ id, path, learning, lines, terms: marks, player, ways, onWays, hidden, stars, onStar, onQuestions, onHold, onLeave, song }: { /** For a song: its lines stand around the one being sung, over one bar with these in it. */ song?: { where: ReactNode; hear: ReactNode }; learning: Learning; /** The lines to come back to. */ stars: ReadonlySet<number>; onStar: (line: number) => void; /** Without it, the last sentence is just the last. */ onQuestions?: () => void; /** Stops the video until a word is closed. */ onHold: () => void; id: string; /** The route that is told what was done. */ path: string; lines: Cue[]; terms: string[]; player: VideoPlayer; ways: Watching; onWays: (some: Partial<Watching>) => void; hidden: boolean; onLeave: () => void }) {
  const terms = useKnownTerms(marks);
  const { state, playing, time, play, pause, seek, playSpan, free } = player;
  const { size, after, pace } = ways;
  const phrases = useMemo(() => phrasesOf(lines, size), [lines, size]);
  const timed = lines.some((l) => l.to > 0);
  const [at, setAt] = useState(() => (timed ? Math.max(0, phraseAt(phrases, time)) : 0));
  const [peek, setPeek] = useState(-1);
  const [reading, setReading] = useState(false);
  const store = `nudges:${id}`;
  const [nudges, setNudges] = useState(() => readNudges(store));
  const { now, problem, voices, start, stop, next, forget } = useShadow();
  const heard = useRef<HTMLAudioElement | null>(null);

  /** Shadowing goes from sentence to sentence until it is stopped. `now` is empty between two rounds. */
  const [on, setOn] = useState(false);
  /** This sentence again and again, until another one is gone to. */
  const [loop, setLoop] = useState(false);
  const [starred, setStarred] = useState(false);
  /** Only the starred sentences are gone through. */
  const only = starred && phrases.some((p) => stars.has(p.line));
  const last = phrases.length - 1;
  /** The next or the previous one to go to; the same when there is none. */
  const beside = (from: number, by: -1 | 1): number => {
    for (let i = from + by; i >= 0 && i <= last; i += by) if (!only || stars.has(phrases[i]?.line ?? -1)) return i;
    return from;
  };
  const phrase = phrases[Math.min(at, last)];
  /** Without times, or without the video, the browser's voice reads it. */
  const filmed = timed && state !== 'failed';
  const name = phrase ? `${phrase.line}:${phrase.from.toFixed(1)}:${phrase.text.length}` : '';
  const nudge = nudges[name];
  const mine = voices.get(name);
  const following = filmed && playing && after === 'on' && !on && !loop && !only;

  useEffect(() => {
    if (following) setAt(Math.max(0, phraseAt(phrases, time)));
  }, [following, phrases, time]);
  useEffect(() => { if (state === 'failed') stop(); }, [state, stop]);
  // Without a microphone there is nothing to go on with; when nobody spoke, there is.
  useEffect(() => { if (problem && problem !== 'silence') setOn(false); }, [problem]);
  useEffect(() => () => { hush(); heard.current?.pause(); }, []);

  const quiet = () => { hush(); setReading(false); heard.current?.pause(); };
  /** Plays one phrase, from the video or read aloud. */
  const original = (i: number, done: () => void, moved?: Nudge, tail = false): (() => void) => {
    const p = phrases[i];
    if (!p) return () => {};
    if (filmed) {
      const { from, to } = nudged(p, moved ?? nudges[`${p.line}:${p.from.toFixed(1)}:${p.text.length}`]);
      playSpan(tail ? Math.max(from, to - TAIL) : from, to, done);
      return () => { free(); pause(); };
    }
    if (!canSpeak()) { done(); return () => {}; }
    setReading(true);
    speakAll([p.text], pace < 1 ? 'slow' : 'normal', learning, (index) => { if (index === null) { setReading(false); done(); } });
    return () => { setReading(false); hush(); };
  };
  const again = (i: number) => void original(i, () => ended.current(i));
  /** One sentence is shadowed. `say` goes straight to saying it, once. */
  const shadow = (i: number, { say = false, speed = pace } = {}) => {
    const p = phrases[i];
    if (!p) return;
    quiet();
    free();
    pause();
    setAt(i);
    setOn(true);
    const key = `${p.line}:${p.from.toFixed(1)}:${p.text.length}`;
    const { from, to } = nudged(p, nudges[key]);
    const ms = filmed ? ((to - from) / speed) * 1000 : Math.max(1500, (p.text.split(/\s+/).length * WORD_MS) / speed);
    void start({ phrase: key, rounds: say ? 1 : ways.rounds, say, echo: ways.echo, ms, original: (done) => original(i, done), onSaid: () => void api('POST', path, { do: 'shadowed', line: p.line }).catch(() => {}), onDone: () => ended.current(i) });
  };
  /** What comes after a sentence, as it is chosen when it ends and not when it began. */
  const ended = useRef<(i: number) => void>(() => {});
  useEffect(() => {
    ended.current = (i) => {
      const to = beside(i, 1);
      if (on) return loop ? shadow(i) : ways.onward && to !== i ? shadow(to) : undefined;
      if (loop || (filmed && after === 'again')) return again(i);
      if (filmed && after === 'on' && only && to !== i) { setAt(to); again(to); }
    };
  });
  /** Whether the video just plays on, from sentence to sentence. */
  const flows = filmed && after === 'on' && !only;
  const go = (i: number) => {
    const to = Math.max(0, Math.min(last, i));
    forget();
    if (to !== at) setLoop(false);
    if (on) return shadow(to);
    quiet();
    setAt(to);
    if (flows && (to !== at || !loop)) seek(phrases[to]?.from ?? 0);
    else again(to);
  };
  const toggle = () => {
    if (playing || reading) { quiet(); return pause(); }
    quiet();
    if (flows && !loop) return play();
    again(at);
  };
  const toggleLoop = () => {
    setLoop(!loop);
    if (on) return;
    // What plays now goes on to its end, or past it.
    if (loop) { if (flows) free(); } else again(at);
  };
  const leaveShadow = () => { stop(); quiet(); free(); pause(); setOn(false); setLoop(false); forget(); };
  const toggleShadow = () => (on ? leaveShadow() : shadow(at));
  const hearMine = () => {
    if (!mine) return;
    quiet();
    pause();
    heard.current = new Audio(mine);
    void heard.current.play().catch(() => {});
  };
  const change = (some: Partial<Watching>) => {
    stop();
    if (some.after) free();
    if (some.size) {
      // Stay at what is being read.
      const cut = phrasesOf(lines, some.size);
      setAt(Math.max(0, filmed && phrase ? phraseAt(cut, phrase.from + 0.2) : cut.findIndex((p) => p.line === phrase?.line)));
    }
    onWays(some);
  };
  const move = (which: 0 | 1, by: number) => {
    const to: Nudge = [...(nudge ?? [0, 0])];
    to[which] = Math.round((to[which] + by) * 10) / 10;
    const all = { ...nudges, [name]: to };
    setNudges(all);
    localStorage.setItem(store, JSON.stringify(all));
    original(at, () => {}, to, which === 1);
  };
  const reset = () => { const all = { ...nudges }; delete all[name]; setNudges(all); localStorage.setItem(store, JSON.stringify(all)); };

  const meanings = useMeanings(phrases, at, ways.meaning);
  const turnMeaning = () => onWays({ meaning: !ways.meaning });
  const changePace = useSpeedKey(pace, (next) => {
    if (!on) return change({ pace: next });
    onWays({ pace: next });
    shadow(at, { speed: next });
  });
  const ahead = beside(at, 1);
  /** After the last sentence come the questions, where there are some. */
  const asks = ahead === at && onQuestions;
  const forward = () => { if (ahead !== at) go(ahead); else if (asks) { leaveShadow(); asks(); } };
  const turnOnward = () => onWays({ onward: !ways.onward });
  useKeys({
    Escape: on ? leaveShadow : onLeave, Space: now ? next : on ? forward : toggle, ArrowLeft: () => go(beside(at, -1)), ArrowRight: on ? forward : () => go(ahead), KeyB: () => phrase && onStar(phrase.line), KeyR: () => go(at), KeyE: on && (() => shadow(at, { say: true })), KeyL: toggleLoop, KeyA: on && turnOnward, KeyD: toggleShadow,
    KeyS: changePace, KeyM: hearMine, KeyT: turnMeaning,
  });
  if (!phrase) return null;
  const veiled = hidden && peek !== at;
  const stages = STAGES.filter((s) => s.stage !== 'echo' || ways.echo);
  const stageAt = stages.findIndex((s) => s.stage === now?.stage);

  const place = (
      <p className="sm muted num">{phrase.who && <b lang={learning}>{phrase.who}</b>}{at + 1} of {phrases.length}{stars.size > 0 && `, ${stars.size} starred`}</p>
  );
  const said = (
      <div className="phrase" onClickCapture={(e) => { if (!asksMeaning(e.target)) return; if (now) stop(); else onHold(); }}>
        <p className={veiled ? 'veiled' : undefined} aria-hidden={veiled || undefined} inert={veiled}><Sentence key={name} text={marked(phrase.text, terms, learning)} learning={learning} /></p>
        {veiled && <Button type="button" variant="secondary" onClick={() => setPeek(at)}><Icon name="show" />Show this one</Button>}
      </div>
  );
  const known = meanings.of(phrase.text);
  const meaning = ways.meaning && (
      <div className="meaning">
        {veiled ? null : known ? <Own still native={known.native}>{known.meaning}</Own>
          : meanings.failed ? <p className="sm" role="status">The translation didn’t load. <button type="button" className="link" onClick={meanings.again}>Try again</button></p>
          : <><span role="status" className="sr">Loading the translation</span><span className="sk" /></>}
      </div>
  );
  const coach = (
      <div className="coach">
        {now ? (
          <>
            <ol className="stages" aria-hidden="true">
              {stages.map((s, i) => <li key={s.stage} className={i < stageAt ? 'past' : i === stageAt ? 'on' : undefined}><i><b key={`${now.round}${now.stage}`} style={i === stageAt ? { animationDuration: `${Math.round(now.ms)}ms` } : undefined} /></i>{s.name}</li>)}
            </ol>
            <p className="live" role="status">{now.mic && <Bars sound={now.mic} />}{STAGES.find((s) => s.stage === now.stage)?.tell}{now.of > 1 && <span className="num">Round {now.round} of {now.of}</span>}<Button type="button" variant="ghost" onClick={next}>{now.stage === 'speak' ? 'I’m done' : 'Skip this step'}<Key>Space</Key></Button></p>
          </>
        ) : problem === 'silence' ? <p className="live" role="status">Your voice wasn’t heard. Move closer to the microphone and press Again.</p>
          : problem ? <Trouble {...MIC[problem]} />
          : mine ? (
            <div className="compare"><span className="sm muted">Compare</span><Button type="button" variant="secondary" onClick={() => { quiet(); original(at, () => {}); }}><Icon name="sound" />Original</Button><Button type="button" variant="secondary" onClick={hearMine}><Icon name="lesson" />You<Key>M</Key></Button></div>
          ) : null}
      </div>
  );
  const options = (
        <Options ways={ways} onChange={change} onMeaning={turnMeaning} filmed={filmed}>
          {stars.size > 0 && <label className="opt"><span>Only the starred sentences</span><Checkbox checked={starred} onCheckedChange={(on) => { stop(); free(); pause(); setStarred(on === true); const first = phrases.findIndex((p) => stars.has(p.line)); if (on === true && !stars.has(phrase.line) && first >= 0) setAt(first); }} /></label>}
          {filmed && (
            <>
              <h3>This sentence</h3>
              {(['Starts', 'Ends'] as const).map((label, i) => (
                <div className="opt" key={label}>
                  <span>{label}<span className="muted num"> {signed(nudge?.[i as 0 | 1] ?? 0)}</span></span>
                  <span className="flex gap-1"><Button type="button" variant="secondary" onClick={() => move(i as 0 | 1, -NUDGE)}>Earlier</Button><Button type="button" variant="secondary" onClick={() => move(i as 0 | 1, NUDGE)}>Later</Button></span>
                </div>
              ))}
              {nudge && <Button type="button" variant="ghost" onClick={reset}><Icon name="retry" />Back to the first times</Button>}
            </>
          )}
        </Options>
  );
  const tool = (icon: IconName, name: string, key: string, pressed: boolean, onClick: () => void, more?: string) => (
        <Button type="button" variant="ghost" className="tool" aria-pressed={pressed} aria-label={name} title={`${name} (${key})`} onClick={onClick}><Icon name={icon} /><span className="t">{name}</span>{more && <span className="num">{more}</span>}<Key>{key}</Key></Button>
  );
  const slower = tool('slow', 'Slower', 'S', pace < 1, changePace, pace === 1 ? undefined : `${pace}×`);
  const repeat = tool('repeat', 'Repeat', 'L', loop, toggleLoop);
  const starButton = (
        <Button type="button" variant="ghost" className={stars.has(phrase.line) ? 'starred' : undefined} aria-pressed={stars.has(phrase.line)} aria-label="Star this sentence" onClick={() => onStar(phrase.line)}><Icon name="star" /><span className="t">{stars.has(phrase.line) ? 'Starred' : 'Star'}</span><Key>B</Key></Button>
  );
  const shadowButton = (
        <Button type="button" size="lg" disabled={state === 'loading'} onClick={toggleShadow}><Icon name="mic" />Shadow<Key>D</Key></Button>
  );
  /** Everything one does with a sentence while shadowing, in one place under it. */
  const shadowDeck = (
      <>
        <div className="turns three">
          <Button type="button" variant="ghost" size="icon" aria-label="Sentence before" title="Sentence before (←)" disabled={beside(at, -1) === at} onClick={() => go(beside(at, -1))}><Icon name="left" /></Button>
          <Button type="button" variant="secondary" size="lg" onClick={() => go(at)}><Icon name="retry" />Again<Key>R</Key></Button>
          <Button type="button" variant="secondary" size="lg" onClick={() => shadow(at, { say: true })}><Icon name="mic" />Just say it<Key>E</Key></Button>
          <Button type="button" size="lg" disabled={ahead === at && !asks} onClick={forward}><Icon name="skip" />{asks ? 'Questions' : 'Next'}<Key>{now ? '→' : 'Space'}</Key></Button>
        </div>
        <div className="switches">
          {slower}{repeat}{tool('right', 'Auto next', 'A', ways.onward, turnOnward)}{starButton}{options}
          <Button type="button" variant="ghost" className="tool" aria-label="Stop shadowing" onClick={leaveShadow}><Icon name="x" /><span className="t">Stop</span><Key>Esc</Key></Button>
        </div>
      </>
  );
  /** A press leaves the focus alone, so that Space still goes on and does not press the same button again. */
  const keepFocus = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest('button')) e.preventDefault(); };
  if (song) {
    /** The lines on one side, the nearest first. */
    const around = (by: -1 | 1) => {
      const all: number[] = [];
      for (let i = at; all.length < AROUND && beside(i, by) !== i;) all.push(i = beside(i, by));
      return all;
    };
    const line = (i: number, far: number) => <button key={i} type="button" className={far ? 'far' : undefined} tabIndex={-1} lang={learning} dir="ltr" onClick={() => go(i)}>{phrases[i]?.text}</button>;
    const long = phrase.text.length > LONG ? ' long' : '';
    return (
      <section className="sung" aria-label="One line at a time">
        <div className={`verse${hidden ? ' covered' : ''}${long}`}>
          <div className="around before">{around(-1).map(line).reverse()}</div>
          <div className="current" key={name}>{said}{meaning}</div>
          <div className="around after">{around(1).map(line)}</div>
        </div>
        {coach}
        <div className="player">
          {song.where}
          {on ? <div className="shadowing" onMouseDown={keepFocus}>{shadowDeck}</div> : <div className="deck">
            <div className="left-of">{song.hear}{place}</div>
            <div className="play">
              <Button type="button" variant="ghost" size="icon" aria-label="Line before" title="Line before (←)" disabled={beside(at, -1) === at} onClick={() => go(beside(at, -1))}><Icon name="back" /></Button>
              <PlayButton playing={playing || reading} loading={state === 'loading'} disabled={state === 'loading'} onClick={toggle} />
              <Button type="button" variant="ghost" size="icon" aria-label="Next line" title="Next line (→)" disabled={beside(at, 1) === at} onClick={() => go(beside(at, 1))}><Icon name="skip" /></Button>
            </div>
            <div className="right-of">{starButton}{options}{shadowButton}</div>
          </div>}
        </div>
      </section>
    );
  }

  return (
    <section className="by-one" aria-label="One sentence at a time">
      {place}
      {said}
      {meaning}
      {coach}
      {on ? <div className="shadowing" onMouseDown={keepFocus}>{shadowDeck}</div> : (
        <div className="shadowing" onMouseDown={keepFocus}>
          <div className="turns">
            <Button type="button" variant="ghost" size="icon" aria-label="Sentence before" title="Sentence before (←)" disabled={beside(at, -1) === at} onClick={() => go(beside(at, -1))}><Icon name="left" /></Button>
            <Button type="button" variant="secondary" size="lg" disabled={state === 'loading'} onClick={toggle}><Icon name={playing || reading ? 'pause' : 'play'} />{playing || reading ? 'Pause' : 'Play'}<Key>Space</Key></Button>
            {asks ? <Button type="button" variant="secondary" onClick={asks}>Questions</Button> : <Button type="button" variant="ghost" size="icon" aria-label="Next sentence" title="Next sentence (→)" disabled={ahead === at} onClick={() => go(ahead)}><Icon name="right" /></Button>}
            {shadowButton}
          </div>
          <div className="switches">{slower}{repeat}{starButton}{options}</div>
        </div>
      )}
    </section>
  );
}
/** The one round button of a song's bar. */
export const PlayButton = ({ playing, loading, disabled, onClick }: { playing: boolean; loading: boolean; disabled: boolean; onClick: () => void }) => {
  const name = playing ? 'Pause' : 'Play';
  return <Button type="button" className="main-play" disabled={disabled} aria-label={name} title={`${name} (Space)`} onClick={onClick}>{loading ? <span className="spin" /> : <Icon name={playing ? 'pause' : 'play'} />}</Button>;
};
const signed = (s: number) => (s === 0 ? 'on time' : `${Math.abs(s).toFixed(1)} s ${s < 0 ? 'earlier' : 'later'}`);

function Options({ ways, onChange, onMeaning, filmed, children }: { ways: Watching; onChange: (some: Partial<Watching>) => void; onMeaning: () => void; filmed: boolean; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild><Button type="button" variant="ghost" aria-label="Options"><Icon name="sliders" /><span className="t">Options</span></Button></PopoverTrigger>
      <PopoverContent aria-label="Options" side="top" align="start" className="options">
        <SpeedSlider pace={ways.pace} onChange={(pace) => onChange({ pace })} />
        <div className="opt"><span>Show</span><Segmented label="Show" value={ways.size} options={[{ value: 'sentence', label: 'Sentences' }, { value: 'part', label: 'Short parts' }]} onChange={(size) => onChange({ size })} /></div>
        {filmed && <div className="opt"><span>At its end</span><Segmented label="At the end of a sentence" value={ways.after} options={[{ value: 'on', label: 'Go on' }, { value: 'stop', label: 'Stop' }, { value: 'again', label: 'Repeat' }]} onChange={(after) => onChange({ after })} /></div>}
        <label className="opt"><span>Show the translation <Key>T</Key></span><Checkbox checked={ways.meaning} onCheckedChange={onMeaning} /></label>
        <h3>Shadowing</h3>
        <div className="opt"><span>Times each</span><Segmented label="Times each sentence" value={ways.rounds} options={[1, 2, 3, 5].map((n) => ({ value: n as Watching['rounds'], label: n }))} onChange={(rounds) => onChange({ rounds })} /></div>
        <label className="opt"><span>A silent moment before you speak</span><Checkbox checked={ways.echo} onCheckedChange={(on) => onChange({ echo: on === true })} /></label>
        <label className="opt"><span>Auto next: go to the next sentence by itself</span><Checkbox checked={ways.onward} onCheckedChange={(on) => onChange({ onward: on === true })} /></label>
        {children}
      </PopoverContent>
    </Popover>
  );
}
