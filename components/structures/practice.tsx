'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { useKeys, type Keys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { MAX_ANSWER, OWNED, type CheckResult, type Lesson, type Moment, type ProviderId } from '@/lib/contract';
import { plain } from '@/lib/core/answers';
import type { Reason } from '@/lib/core/errors';
import { frameParts, markFrame } from '@/lib/core/frame';
import { picturesOf } from '@/lib/core/pictures';
import { stepsOf, type Step } from '@/lib/core/practice';
import { letters } from '@/lib/core/term';
import { LEARNING_INFO, tongueOf } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Frame } from '../frame';
import { fullMeaning, homeMeaning, Key, Mixed, Modal, own, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { MisheardWords } from '../review/heard';
import { Listening } from '../review/listening';
import { Result, Term } from '../review/parts';
import { SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { HelpWords, Moment as Asked, Sentence } from '../sentence';
import { useShell } from '../shell';
import { Finish, type FromText } from './finish';
import { LessonBody } from './lesson';
import { MomentScene, useMoment } from './moment';
import { Lit, Place } from './place';

export interface PracticeItem { id: string; lesson: Lesson; right: number; video: string | null; moment: Moment | null }
type Phase =
  | { at: 'ask' | 'listen' | 'silence' | 'checking' | 'slow' }
  | { at: 'failed'; reason: Reason | undefined }
  | { at: 'result'; result: CheckResult };
type Hint = 'meaning' | 'words' | 'gaps' | 'frame' | 'sample';

const SLOW = 8_000;
const GIVE_UP = 30_000;
/** After this many misses in one scene it goes on with a sample. */
const PATIENCE = 2;
/** Captions longer than this are set smaller. */
const LONG = 110;
const HINTS: Record<Step['kind'], Hint[]> = { hear: [], finish: ['gaps', 'sample'], say: ['words', 'sample'], recall: ['meaning', 'words', 'frame', 'sample'] };
const NAMES: Record<Step['kind'], string> = { hear: 'Hear it', finish: 'Finish it', say: 'Say it', recall: 'From memory' };
const HINT_NAMES = { meaning: 'What it means', words: 'Helper words', gaps: 'What goes in the gaps', sample: 'You could say' };

/** One structure in a few short scenes: hear it, finish it, say it, say it from memory. */
export function Practice({ item, from, next, back, provider }: { item: PracticeItem; from: FromText; /** The address of the next structure. */ next: string | null; back: string; provider: ProviderId }) {
  const router = useRouter();
  const { id, lesson, moment, video } = item;
  const { card } = lesson;
  const { learning, native } = card;
  const [{ steps, spare }, setPlan] = useState(() => stepsOf(item.right));
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const [phase, setPhase] = useState<Phase>({ at: 'ask' });
  const [text, setText] = useState('');
  const [hints, setHints] = useState(0);
  const [misses, setMisses] = useState(0);
  const [heard, setHeard] = useState(false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [right, setRight] = useState(item.right);
  const [joined, setJoined] = useState(false);
  /** The last right sentence of the learner's own, with the structure marked. */
  const [said, setSaid] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [ended, setEnded] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const page = useRef<HTMLElement>(null);
  const checking = useRef<AbortController | null>(null);

  const step = steps[at];
  if (!step) throw new Error('nothing to practise');
  const { kind, index } = step;
  const own_ = kind === 'say' || kind === 'recall';
  const start = kind === 'finish' ? lesson.starts[index] ?? '' : '';
  const situation = card.situations[index] ?? card.situations[0];
  const sample = own_ && situation ? situation.answer : lesson.examples[index] ?? '';
  const open = HINTS[kind].slice(0, hints);
  const marked = (sentence: string) => markFrame(sentence, card.term, learning) ?? sentence;
  // Only the end is written, but someone may say all of it.
  const whole = !start || letters(text).startsWith(letters(start)) ? text.trim() : `${start} ${text.trim()}`;
  const usable = Boolean(letters(text)) && letters(whole) !== letters(start);

  const go = async (to: number) => {
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!quiet) await page.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-out' }).finished;
    hush();
    setAt(to);
    setPhase({ at: 'ask' });
    setText('');
    setHints(0);
    setMisses(0);
    setHeard(false);
    setTrouble(null);
    window.scrollTo(0, 0);
    if (!quiet) page.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,0,0,1)' });
  };
  const close = () => {
    checking.current?.abort();
    speech.cancel();
    hush();
    flush();
    setEnded(true);
  };
  const end = () => {
    if (said) return close();
    checking.current?.abort();
    flush();
    router.push(back);
  };
  const goOn = () => {
    if (at + 1 < steps.length) return void go(at + 1);
    // A scene that went wrong is worth one more.
    if (spare && tried && right < OWNED) {
      setPlan({ steps: [...steps, spare], spare: null });
      return void go(at + 1);
    }
    if (!tried) return end();
    close();
  };

  /** The scene whose sentence was spoken. */
  const spoken = useRef(-1);
  const speech = useSpeech(learning, {
    onText: (words) => { spoken.current = at; setText(words.slice(0, MAX_ANSWER)); setHeard(true); setPhase({ at: 'ask' }); },
    onNothing: () => setPhase({ at: 'silence' }),
    onTrouble: (t) => { setTrouble(t); setPhase({ at: 'ask' }); },
  });
  const asking = phase.at === 'ask' && kind !== 'hear' && !ended;
  useEffect(() => { if (asking) field.current?.focus(); }, [asking, at]);
  // For browsers without field-sizing.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || CSS.supports('field-sizing', 'content')) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, asking]);
  useEffect(() => () => { checking.current?.abort(); hush(); }, []);

  const check = async () => {
    if (!usable) return;
    const stop = new AbortController();
    checking.current = stop;
    setPhase({ at: 'checking' });
    setTrouble(null);
    setHeard(false);
    const slow = setTimeout(() => setPhase({ at: 'slow' }), SLOW);
    let late = false;
    const giveUp = setTimeout(() => { late = true; stop.abort(); }, GIVE_UP);
    try {
      const reply = await api<{ result: CheckResult; right: number; joined: boolean }>('POST', `structures/${id}/check`, { step: own_ ? 'say' : 'finish', index, answer: whole.slice(0, MAX_ANSWER), helped: open.includes('sample'), aloud: spoken.current === at }, stop.signal);
      if (stop.signal.aborted) return;
      const { result } = reply;
      setRight(reply.right);
      setJoined(joined || reply.joined);
      if (own_) setTried(true);
      if (result.verdict === 'correct' && !result.otherWord) {
        setDone(new Set([...done, at]));
        if (own_ && !open.includes('sample')) setSaid(marked(result.better));
      } else setMisses(misses + 1);
      setPhase({ at: 'result', result });
    } catch (error) {
      if (late || !stop.signal.aborted) setPhase({ at: 'failed', reason: late ? 'timeout' : error instanceof ApiError ? error.reason : undefined });
    } finally {
      clearTimeout(slow);
      clearTimeout(giveUp);
    }
  };
  const listen = () => { if (trouble === 'unsupported') return; setTrouble(null); setHeard(false); setPhase({ at: 'listen' }); speech.start(); };
  const stopListening = () => { speech.cancel(); setPhase({ at: 'ask' }); };
  const again = () => setPhase({ at: 'ask' });
  const change = () => { checking.current?.abort(); again(); };
  const hint = () => { if (hints < HINTS[kind].length) setHints(hints + 1); field.current?.focus(); };

  const result = phase.at === 'result' ? phase.result : null;
  const good = result?.verdict === 'correct' && !result.otherWord;
  const over = result !== null && (good || misses >= PATIENCE);
  const keys: Record<Phase['at'], Keys> = {
    ask: { 'Ctrl+KeyS': goOn, 'Ctrl+Slash': hint, 'Ctrl+KeyM': listen },
    listen: { Enter: () => (speech.transcript.sure || speech.transcript.rest) && speech.stop(), Escape: stopListening },
    silence: { Enter: listen, Escape: again },
    checking: { Escape: change }, slow: { Escape: change },
    failed: { 'Ctrl+KeyS': goOn, Enter: check, KeyR: check },
    result: over ? { Enter: goOn } : { Enter: again, KeyN: goOn },
  };
  // The first scene has its own keys.
  useKeys(ended ? {} : { Escape: end, ...(kind === 'hear' ? {} : keys[phase.at]) });

  const pictures = picturesOf(lesson, video);
  if (ended) return <Finish from={from} id={id} lesson={lesson} pictures={pictures} said={said} right={right} joined={joined} next={next} back={back} />;

  const locked = phase.at === 'checking' || phase.at === 'slow' || phase.at === 'failed';
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing || locked) return;
    event.preventDefault();
    void check();
  };
  const problem = phase.at === 'failed' ? problemOf(phase.reason, provider) : null;
  const small = result ? !good : phase.at === 'failed' || trouble !== null;
  const rows = open.filter((h) => h !== 'frame');
  const caption = kind === 'finish'
    ? <div className="cap" lang={learning} dir="ltr"><Lit text={marked(start)} /> …</div>
    : situation && <div className="cap own" {...own(tongueOf(situation.ask.native, card))} style={situation.ask.native.length + situation.task.length > LONG ? { fontSize: 'var(--text-lg)' } : undefined}><Asked situation={situation} data={card} /></div>;

  return (
    <div className="rv nofoot pr">
      <header className="top">
        <Button type="button" variant="ghost" aria-label="End practice" onClick={end}><Icon name="x" /><span className="t">End</span>{(kind === 'hear' || !keys[phase.at].Escape) && <Key>Esc</Key>}</Button>
        <ol className="segs" aria-label="Scenes">{steps.map((s, i) => <li key={i} aria-current={i === at ? 'step' : undefined} data-is={done.has(i) || i < at ? 'done' : i === at ? 'now' : undefined}><span className="sr">{NAMES[s.kind]}</span></li>)}</ol>
        <span className="sm muted">{NAMES[kind]}</span>
      </header>
      <main ref={page}>
        {kind === 'hear' ? <Hearing lesson={lesson} moment={moment} video={video} onNext={goOn} /> : (
          <>
            <Place pictures={pictures} small={small}>{caption}</Place>
            <div className="col">
              {!result && (
                <div className="ask">
                  {kind === 'finish' ? <span>Finish the sentence your way</span>
                    : kind === 'say' || open.includes('frame') ? <><span>Say it with</span><Term data={card} /></>
                    : <><span>Say it with</span><strong className="mark blank" role="img" aria-label="The structure you just used, from memory">{frameParts(card.term).map(({ text: t, slot }) => (slot ? '…' : t.replace(/[\p{L}\p{N}]/gu, '·'))).join('')}</strong></>}
                </div>
              )}
              <label className="sr" htmlFor="answer" hidden={Boolean(result) || phase.at === 'listen' || phase.at === 'silence'}>{start ? 'The end of the sentence' : 'Your sentence'}</label>
              <textarea id="answer" ref={field} className="write" hidden={phase.at !== 'ask' && !locked} rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_ANSWER}
                placeholder={start ? 'Type the end of the sentence' : `Type your sentence in ${LEARNING_INFO[learning].name}`} readOnly={locked} value={text} onKeyDown={onKeyDown} onChange={(e) => { setText(e.target.value); setHeard(false); }}
                style={{ ...(locked ? { borderColor: 'var(--line)' } : {}), ...(text.length > 90 ? { fontSize: 'var(--text-xl)' } : {}) }} />
              {phase.at === 'ask' && (
                <>
                  {heard && <p className="live">Fix any word that was heard wrong, then check.</p>}
                  {trouble && <Trouble {...SPEECH[trouble]} />}
                  <div className="acts">
                    <Button type="button" variant="ghost" size="lg" onClick={goOn}>Skip<Key>Ctrl S</Key></Button>
                    {hints < HINTS[kind].length && <Button type="button" variant="secondary" size="lg" onClick={hint}><Icon name="hint" />{hints ? 'Next hint' : 'Hint'}<Key>Ctrl /</Key></Button>}
                    {text || trouble === 'unsupported' ? <Button type="button" size="lg" disabled={!usable} onClick={check}>Check<Key>Enter</Key></Button>
                      : <Button type="button" size="lg" onClick={listen}><Icon name="mic" />Speak<Key>Ctrl M</Key></Button>}
                  </div>
                  {rows.length > 0 && (
                    <ul className="hints" aria-label="Hints, newest first" aria-live="polite">
                      {rows.toReversed().map((h) => (
                        <li key={h}>
                          <h2>{HINT_NAMES[h as keyof typeof HINT_NAMES]}</h2>
                          {h === 'words' ? situation && <HelpWords situation={situation} data={card} />
                            : h === 'meaning' ? <Own native={native} known={card.home?.short} className="text-xl">{card.short.native}</Own>
                            : h === 'gaps' ? <Own native={native}><Mixed text={lesson.how} card={card} /></Own>
                            : <p><Sentence text={sample} learning={learning} /></p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {phase.at === 'listen' && (
                <>
                  <Listening transcript={speech.transcript} learning={learning} />
                  <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={stopListening}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!speech.transcript.sure && !speech.transcript.rest} onClick={speech.stop}>Stop<Key>Enter</Key></Button></div>
                </>
              )}
              {phase.at === 'silence' && (
                <>
                  <p className="write muted">Nothing was heard</p>
                  <p className="live" role="status">Move closer to the microphone and try again, or type your sentence.</p>
                  <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={again}>Type instead<Key>Esc</Key></Button><Button type="button" size="lg" autoFocus onClick={listen}><Icon name="mic" />Try again<Key>Enter</Key></Button></div>
                </>
              )}
              {(phase.at === 'checking' || phase.at === 'slow') && (
                <>
                  <div className="line" aria-hidden="true"><i /></div>
                  <p className="live" role="status">{phase.at === 'slow' ? 'Still checking. This is taking longer than usual.' : 'Checking your sentence'}</p>
                  <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={change}>Change my answer<Key>Esc</Key></Button></div>
                </>
              )}
              {problem && phase.at === 'failed' && (
                <>
                  <Trouble title="Your sentence wasn’t checked." fix={`${phase.reason === 'timeout' ? problem.title.replace('in time', 'within 30 seconds') : `${problem.title} ${problem.fix}`} Your sentence is safe.`} />
                  <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={goOn}>Skip<Key>Ctrl S</Key></Button><Button type="button" size="lg" autoFocus onClick={check}><Icon name="retry" />Try again<Key>Enter</Key></Button></div>
                </>
              )}
              {result && (
                <>
                  <Result result={good ? { ...result, better: marked(result.better) } : result} data={card} />
                  <MisheardWords words={result.heard} learning={learning} />
                  {!good && over && !result.points.length && <div className="better"><h2>You could also say</h2><p><Sentence text={sample} learning={learning} /></p></div>}
                  <div className="acts">
                    {over ? <Button key="n" type="button" size="lg" autoFocus onClick={goOn}>Next<Key>Enter</Key></Button> : (
                      <>
                        <Button type="button" variant="ghost" size="lg" onClick={goOn}>Next<Key>N</Key></Button>
                        <Button key="a" type="button" size="lg" autoFocus onClick={again}>Say it again<Key>Enter</Key></Button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

interface HearingProps { lesson: Lesson; video: string | null; moment: Moment | null; onNext: () => void }
/** The first scene: the sentence as it was said, in the video when there is one. */
const Hearing = ({ moment, ...props }: HearingProps) => (moment ? <InVideo {...props} moment={moment} /> : <Heard {...props} />);

function InVideo({ moment, ...props }: Omit<HearingProps, 'moment'> & { moment: Moment }) {
  const player = useMoment(moment);
  return <Heard {...props} player={player} />;
}

function Heard({ lesson, video, player, onNext }: Omit<HearingProps, 'moment'> & { player?: ReturnType<typeof useMoment> }) {
  const { say } = useShell();
  const [more, setMore] = useState(false);
  const { card, line } = lesson;
  const { learning, native } = card;
  const filmed = player && player.state !== 'failed';
  const read = () => say(plain(line), learning);
  const play = filmed ? player.play : read;
  const latest = useRef(read);
  // Without the video, the sentence is read out as the scene opens.
  useEffect(() => { if (!filmed) latest.current(); }, [filmed]);
  useKeys({ Enter: onNext, KeyR: play, 'Ctrl+Slash': () => setMore(true) });
  const caption = <div className="cap" lang={learning} dir="ltr" style={line.length > LONG ? { fontSize: 'var(--text-lg)' } : undefined}><Lit text={line} /></div>;
  const still = <Place pictures={picturesOf(lesson, video, 'video')}>{caption}</Place>;
  return (
    <>
      {player && video ? <MomentScene player={player} video={video} otherwise={still}>{caption}</MomentScene> : still}
      <div className="col">
        <Own native={native} known={homeMeaning(card)} className="says">{fullMeaning(card)}</Own>
        <Own native={native} className="when"><Mixed text={lesson.when} card={card} /></Own>
        <div className="acts">
          <Button type="button" variant="ghost" size="lg" onClick={() => setMore(true)}>More about it<Key>Ctrl /</Key></Button>
          <Button type="button" variant="secondary" size="lg" aria-label="Play again" onClick={play}><Icon name={filmed ? 'retry' : 'sound'} /><span className="t">Play again</span><Key>R</Key></Button>
          <Button type="button" size="lg" autoFocus onClick={onNext}>My turn<Key>Enter</Key></Button>
        </div>
      </div>
      {more && <Modal study wide title={<span className="frame" lang={learning}><Frame term={card.term} /></span>} onClose={() => setMore(false)}><LessonBody lesson={lesson} /></Modal>}
    </>
  );
}
