'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { api, ApiError } from '@/lib/client/api';
import { useKeys, type Keys } from '@/lib/client/use-keys';
import { canSpeak, hush, speakAll } from '@/lib/client/voice';
import { MAX_LINE, type ProviderId, type TalkRound, type TalkRow } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { letters } from '@/lib/core/term';
import { LEARNING_INFO } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Key, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Listening } from '../review/listening';
import { SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Place } from '../structures/place';
import { Help } from './help';
import { SaidBefore } from '../said-before';
import { Face, Goals, lessonsOf, mineOf, needsProvider, picturesOf, speakerOf, Top, ToUse } from './parts';

type Phase = { at: 'turn' | 'listen' | 'silence' | 'waiting' } | { at: 'failed'; reason: Reason | undefined };
const GIVE_UP = 45_000;
/** When the microphone opens by itself, a shorter pause ends a line, and there is more time to begin. */
const HANDS_FREE_LISTEN = { patience: 5000, first: 15_000 };
const LISTEN = { first: 15_000 };
/** Some computers never say that a voice has ended. */
const longest = (line: string) => 5000 + line.length * 130;
const unsent = (roundId: string) => `talk:line:${roundId}`;
const HANDS_FREE = 'talk:handsfree';

/** The conversation: the partner speaks, the learner answers, nobody corrects anything until the end. */
export function Chat({ talk, round: first, quiet, provider, onLeave, onOver }: { talk: TalkRow; round: TalkRound; /** Goes on with an old conversation: nothing is read aloud. */ quiet: boolean; provider: ProviderId; onLeave: () => void; onOver: (round: TalkRound) => void }) {
  const { learning, native, scene } = talk;
  const { voice } = useShell();
  const [round, setRound] = useState(first);
  const [phase, setPhase] = useState<Phase>({ at: 'turn' });
  const [text, setText] = useState('');
  /** The line that is on its way, or being said anew. */
  const [mine, setMine] = useState<{ at: number; text: string; aloud: boolean; raw?: string | undefined } | null>(null);
  const [redo, setRedo] = useState<number | null>(null);
  /** The text in the field was spoken, so it can be said again and not only typed. */
  const [anew, setAnew] = useState(false);
  const [helping, setHelping] = useState(false);
  /** The partner's voice is heard. */
  const [speaking, setSpeaking] = useState(false);
  /** The text of the scene, which was read before the start. */
  const [told, setTold] = useState(quiet);
  /** A sentence from the help, to be said now. */
  const [hold, setHold] = useState('');
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [free, setFree] = useState(true);
  const field = useRef<HTMLTextAreaElement>(null);
  const speak = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);
  const partner = scene.partner ?? { name: 'Sam', who: '' };

  const turns = redo === null ? round.turns : round.turns.slice(0, redo);
  const said = turns.filter((t) => t.by === 'me').length;
  const over = round.over && redo === null;

  const speech = useSpeech(learning, {
    onText: (words, _, raw) => void send(words.slice(0, MAX_LINE), true, raw.slice(0, 2 * MAX_LINE)),
    onNothing: () => setPhase({ at: 'silence' }),
    onTrouble: (t) => { setTrouble(t); setPhase({ at: 'turn' }); },
  }, free ? HANDS_FREE_LISTEN : LISTEN);

  const listen = () => { if (trouble === 'unsupported') return; silent(); setTrouble(null); setHelping(false); setPhase({ at: 'listen' }); speech.start(); };
  /** By itself only for someone who speaks, and not while they do something else. */
  const opens = free && !text && !helping && !trouble && redo === null && turns.findLast((t) => t.by === 'me')?.aloud !== false;
  const latest = useRef({ listen, opens });
  useEffect(() => void (latest.current = { listen, opens }));
  /** Only the end of the newest line opens the microphone. */
  const reading = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const read = useCallback((line: string, last: boolean) => {
    const turn = ++reading.current;
    const after = (cut = false) => {
      if (turn !== reading.current) return;
      reading.current++;
      clearTimeout(timer.current);
      setSpeaking(false);
      // Not into another voice, and not while the learner looks a word up.
      if (latest.current.opens && !last && !cut && !document.querySelector('[data-layer]')) latest.current.listen();
    };
    if (!canSpeak()) return after();
    setSpeaking(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(after, longest(line));
    speakAll([line], voice, learning, (i, cut) => i === null && after(cut), () => speakerOf(scene));
  }, [voice, learning, scene]);
  /** Whatever is touched among the lines may speak: the microphone does not listen to it. What was said so far stays. */
  const pause = () => {
    if (phase.at !== 'listen') return;
    const so = `${speech.transcript.sure} ${speech.transcript.rest}`.trim();
    speech.cancel();
    if (so) { setText(so); setAnew(true); }
    setPhase({ at: 'turn' });
  };
  const silent = () => { reading.current++; clearTimeout(timer.current); hush(); setSpeaking(false); };

  useEffect(() => {
    setFree(localStorage.getItem(HANDS_FREE) !== '0');
    // What was on its way when the page was left.
    const lost = JSON.parse(localStorage.getItem(unsent(first.id)) ?? 'null') as { at: number; text: string } | null;
    if (lost?.at === first.turns.length) setText(lost.text);
  }, [first]);
  useEffect(() => {
    const opener = first.turns.at(-1);
    if (!quiet && opener?.by === 'them') read(opener.text, false);
    return () => { reading.current++; clearTimeout(timer.current); hush(); stop.current?.abort(); };
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The newest line is in sight; the first one is under the photo already.
  const count = turns.length + Number(mine !== null);
  const box = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  // What is below grows with the help and with a long line: the partner's last line stays above it.
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setTall(Math.round(entry?.contentRect.height ?? 0)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { if (count > 1 || helping) end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [count, phase.at, helping, tall]);
  // Whoever speaks goes on speaking, whoever types goes on typing.
  const typed = turns.findLast((t) => t.by === 'me')?.aloud === false;
  const my = phase.at === 'turn' && !over;
  useEffect(() => { if (my) (typed || redo !== null ? field : speak).current?.focus({ preventScroll: true }); }, [my, typed, redo]);

  const send = async (line: string, aloud: boolean, raw?: string) => {
    const at = redo ?? round.turns.length;
    if (!letters(line)) return;
    silent();
    const control = new AbortController();
    stop.current = control;
    setMine({ at, text: line, aloud, raw });
    setText('');
    setAnew(false);
    setTrouble(null);
    setHelping(false);
    setHold('');
    localStorage.setItem(unsent(round.id), JSON.stringify({ at, text: line }));
    setPhase({ at: 'waiting' });
    let late = false;
    const timer = setTimeout(() => { late = true; control.abort(); }, GIVE_UP);
    try {
      const next = await api<TalkRound>('POST', `talk/${talk.id}/say`, { at, text: line, aloud, raw }, control.signal);
      if (control.signal.aborted) return;
      localStorage.removeItem(unsent(round.id));
      setRound(next);
      setMine(null);
      setRedo(null);
      setPhase({ at: 'turn' });
      const answer = next.turns.at(-1);
      if (answer) read(answer.text, next.over);
    } catch (e) {
      if (late || !control.signal.aborted) setPhase({ at: 'failed', reason: late ? 'timeout' : e instanceof ApiError ? e.reason : undefined });
    } finally {
      clearTimeout(timer);
    }
  };
  /** Takes the line that is on its way back into the field. */
  const change = () => { stop.current?.abort(); setText(mine?.text ?? ''); setAnew(mine?.aloud ?? false); setMine(null); setPhase({ at: 'turn' }); requestAnimationFrame(() => field.current?.focus()); };
  const sayAnew = () => {
    const at = round.turns.findLastIndex((t) => t.by === 'me');
    if (at < 0) return;
    silent();
    setText(round.turns[at]?.text ?? '');
    setAnew(round.turns[at]?.aloud !== false);
    setRedo(at);
  };
  const keep = () => { setRedo(null); setText(''); setAnew(false); };
  const resend = () => mine && void send(mine.text, mine.aloud, mine.raw);
  const cancel = () => { speech.cancel(); setPhase({ at: 'turn' }); };
  const usable = Boolean(speech.transcript.sure || speech.transcript.rest);
  const help = () => { silent(); setHelping(!helping); };
  const start = (idea: string) => { setHelping(false); setText(idea); requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(idea.length, idea.length); }); };
  const leave = () => { silent(); onLeave(); };
  const finish = () => { silent(); onOver(round); };
  const toggleFree = (on: boolean) => { setFree(on); localStorage.setItem(HANDS_FREE, on ? '1' : '0'); };

  const keys: Record<Phase['at'], Keys> = {
    turn: { Escape: redo === null ? leave : keep, 'Ctrl+KeyM': !over && listen, 'Ctrl+Slash': !over && help, Enter: over && finish, 'Ctrl+Enter': said > 0 && redo === null && finish },
    listen: { Enter: () => usable && speech.stop(), Escape: cancel },
    silence: { Enter: listen, Escape: () => setPhase({ at: 'turn' }) },
    waiting: { Escape: change },
    failed: { Enter: resend, Escape: change },
  };
  useKeys(keys[phase.at]);
  const onKeyDown = (e: KeyboardEvent) => { if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return; e.preventDefault(); void send(text.trim(), false); };

  const problem = phase.at === 'failed' ? problemOf(phase.reason, provider) : null;
  const lastMine = turns.findLastIndex((t) => t.by === 'me');
  return (
    <div className="rv nofoot tk">
      <div className="stay">
        <Top label="Leave" onEnd={leave} esc={phase.at === 'turn' && redo === null}
          middle={<div><span className="sm muted" lang={learning}>{scene.title}</span><div className="segs" role="progressbar" aria-label="Goals reached" aria-valuenow={round.reached.length} aria-valuemin={0} aria-valuemax={scene.goals.length}>{scene.goals.map((g, i) => <i key={g}><b style={{ width: round.reached.includes(i) ? '100%' : 0 }} /></i>)}</div></div>} />
        <Goals talk={talk} reached={round.reached} />
      </div>
      <main onClickCapture={(e) => e.target instanceof Element && e.target.closest('button:not(.tell-me), .tap') && pause()}>
        <Place pictures={picturesOf(scene.image?.url ?? null, scene.title)} small>
          {told ? <Own native={native} className="cap">{scene.place}</Own> : <Button type="button" variant="secondary" className="tell-me" onClick={() => setTold(true)}>The situation</Button>}
        </Place>
        <div className="talking">
          <ol className="bubbles" aria-label="The conversation">
            {turns.map((t, i) => (
              <li key={i} className={t.by}>
                {t.by === 'them' ? <><Face name={partner.name} /><span className="who">{partner.name}{speaking && i === turns.length - 1 && <span className="lv" role="img" aria-label="is speaking"><i /><i /><i /><i /><i /></span>}</span><p><SaidBefore value={turns[i - 1]?.text ?? ''}><Sentence text={t.text} learning={learning} /></SaidBefore></p><Button type="button" variant="ghost" size="icon" aria-label="Hear it again" onClick={() => { silent(); read(t.text, over || phase.at === 'waiting' || phase.at === 'failed'); }}><Icon name="sound" /></Button></>
                  : <><span className="sr">You</span><p><SaidBefore value={turns[i - 1]?.text ?? ''}><Sentence bare text={t.text} learning={learning} /></SaidBefore></p>{i === lastMine && my && redo === null && <Button type="button" variant="ghost" size="icon" aria-label="Change what I said" title="Change what I said" onClick={sayAnew}><Icon name="edit" /></Button>}</>}
              </li>
            ))}
            {mine && <li className="me"><span className="sr">You</span><p lang={learning} dir="ltr">{mine.text}</p></li>}
            {phase.at === 'waiting' && <li className="them"><Face name={partner.name} /><span className="who">{partner.name}</span><p className="dots" role="status"><span className="sr">{partner.name} is thinking</span><i /><i /><i /></p></li>}
          </ol>
        </div>
      </main>
      <div className="say" ref={box}>
        <div className="col">
          {!over && phase.at !== 'failed' && !helping && <ToUse talk={talk} fixes={lessonsOf(talk, round)} text={[mineOf(turns), mine?.text, phase.at === 'listen' && `${speech.transcript.sure} ${speech.transcript.rest}`].filter(Boolean).join('\n')} />}
          {hold && (phase.at === 'turn' || phase.at === 'listen' || phase.at === 'silence') && <p className="hold muted" lang={learning} dir="ltr">{hold}</p>}
          {over ? (
            <div className="acts"><p className="muted">{round.reached.length === scene.goals.length ? 'You got everything done.' : 'The conversation is over.'}</p><Button type="button" size="lg" autoFocus onClick={finish}>See how it went<Key>Enter</Key></Button></div>
          ) : phase.at === 'listen' ? (
            <>
              <Listening transcript={speech.transcript} learning={learning} quiet={speech.quiet} ending="Sending" hint={round.ideas[0] && <span lang={learning} dir="ltr">{round.ideas[0].start.replace(/[.…\s]+$/, '')} …</span>} />
              <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={cancel}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!usable} onClick={speech.stop}>Send<Key>Enter</Key></Button></div>
            </>
          ) : phase.at === 'silence' ? (
            <div className="acts"><p className="muted" role="status">Nothing was heard.</p><Button type="button" variant="secondary" size="lg" onClick={() => setPhase({ at: 'turn' })}>Type instead<Key>Esc</Key></Button><Button type="button" size="lg" autoFocus onClick={listen}><Icon name="mic" />Try again<Key>Enter</Key></Button></div>
          ) : phase.at === 'waiting' ? (
            <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={change}>Change what I said<Key>Esc</Key></Button></div>
          ) : problem ? (
            <>
              <Trouble title={`${partner.name} didn’t hear that.`} fix={`${problem.title} ${problem.fix} Your line is safe.`} />
              <div className="acts">{phase.at === 'failed' && needsProvider(phase.reason) && <Link className={buttonVariants({ variant: 'ghost', size: 'lg' })} href="/settings">Change provider</Link>}<Button type="button" variant="secondary" size="lg" onClick={change}>Change what I said<Key>Esc</Key></Button><Button type="button" size="lg" autoFocus onClick={resend}><Icon name="retry" />Try again<Key>Enter</Key></Button></div>
            </>
          ) : (
            <>
              {helping && <Help talk={talk} ideas={round.ideas} onStart={start} onSay={(sentence) => { setHold(sentence); listen(); }} />}
              {trouble && <Trouble {...SPEECH[trouble]} />}
              <div className="line-in">
                <textarea ref={field} aria-label="Your line" rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_LINE} placeholder={speaking ? `${partner.name} is speaking` : redo === null ? `Or type in ${LEARNING_INFO[learning].name}` : 'Say it another way'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
                {text && anew && trouble !== 'unsupported' && <Button type="button" variant="secondary" size="lg" className="say-anew" aria-label="Say it again" onClick={listen}><Icon name="mic" /><span>Say it again</span></Button>}
                {text ? <Button type="button" size="lg" disabled={!letters(text)} onClick={() => void send(text.trim(), false)}>Send<Key>Enter</Key></Button>
                  : <Button ref={speak} type="button" size="lg" disabled={trouble === 'unsupported'} onClick={listen}><Icon name="mic" />{speaking ? 'Answer now' : 'Speak'}<Key>Ctrl M</Key></Button>}
              </div>
              <div className="under-say">
                <Button type="button" variant="ghost" aria-expanded={helping} onClick={help}><Icon name="hint" />{helping ? 'Hide help' : 'Help me'}<Key>Ctrl /</Key></Button>
                {redo === null && <label className="sm muted"><Checkbox checked={free} onCheckedChange={(on) => toggleFree(on === true)} />{free && typed ? 'Mic opens after you speak' : 'Mic opens by itself'}</label>}
                {redo !== null ? <Button type="button" variant="ghost" onClick={keep}>Keep the old line<Key>Esc</Key></Button>
                  : <Button type="button" variant="ghost" disabled={!said} onClick={finish}>Finish<Key>Ctrl Enter</Key></Button>}
              </div>
            </>
          )}
        </div>
      </div>
      <div ref={end} />
    </div>
  );
}
