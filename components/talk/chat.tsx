'use client';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { api, ApiError } from '@/lib/client/api';
import { useKeys, type Keys } from '@/lib/client/use-keys';
import { canSpeak, hush, speakAll } from '@/lib/client/voice';
import { MAX_LINE, type ProviderId, type TalkRound, type TalkRow } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { letters } from '@/lib/core/term';
import { LEARNING_INFO } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Hear, Key, own, Trouble } from '../common';
import { Icon } from '../icon';
import { Listening } from '../review/listening';
import { SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Place } from '../structures/place';
import { Help } from './help';
import { Goals, lessonsOf, mineOf, picturesOf, Top, ToUse } from './parts';

type Phase = { at: 'turn' | 'listen' | 'silence' | 'waiting' } | { at: 'failed'; reason: Reason | undefined };
const GIVE_UP = 45_000;
/** When the microphone opens by itself, a shorter pause ends a line. */
const HANDS_FREE_PAUSE = 4000;
const HANDS_FREE = 'talk:handsfree';

/** The conversation: the partner speaks, the learner answers, nobody corrects anything until the end. */
export function Chat({ talk, round: first, quiet, provider, onLeave, onOver }: { talk: TalkRow; round: TalkRound; /** Goes on with an old conversation: nothing is read aloud. */ quiet: boolean; provider: ProviderId; onLeave: () => void; onOver: () => void }) {
  const { learning, native, scene } = talk;
  const { voice } = useShell();
  const [round, setRound] = useState(first);
  const [phase, setPhase] = useState<Phase>({ at: 'turn' });
  const [text, setText] = useState('');
  /** The line that is on its way, or being said anew. */
  const [mine, setMine] = useState<{ at: number; text: string; aloud: boolean } | null>(null);
  const [redo, setRedo] = useState<number | null>(null);
  const [helping, setHelping] = useState(false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [free, setFree] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const speak = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);
  const partner = scene.partner ?? { name: 'Sam', who: '' };

  const turns = redo === null ? round.turns : round.turns.slice(0, redo);
  const said = turns.filter((t) => t.by === 'me').length;
  const over = round.over && redo === null;

  const speech = useSpeech(learning, {
    onText: (words) => void send(words.slice(0, MAX_LINE), true),
    onNothing: () => setPhase({ at: free ? 'turn' : 'silence' }),
    onTrouble: (t) => { setTrouble(t); setPhase({ at: 'turn' }); },
  }, free ? HANDS_FREE_PAUSE : undefined);

  const listen = () => { if (trouble === 'unsupported') return; setTrouble(null); setPhase({ at: 'listen' }); speech.start(); };
  const latest = useRef({ listen, free });
  useEffect(() => void (latest.current = { listen, free }));
  /** Only the end of the newest line opens the microphone. */
  const reading = useRef(0);
  const read = useCallback((line: string, last: boolean) => {
    const turn = ++reading.current;
    const after = () => { if (turn === reading.current && latest.current.free && !last) latest.current.listen(); };
    if (!canSpeak()) return after();
    speakAll([line], voice, learning, (i) => i === null && after());
  }, [voice, learning]);
  const silent = () => { reading.current++; hush(); };

  useEffect(() => setFree(localStorage.getItem(HANDS_FREE) === '1'), []);
  useEffect(() => {
    const opener = first.turns.at(-1);
    if (!quiet && opener?.by === 'them') read(opener.text, false);
    return () => { reading.current++; hush(); stop.current?.abort(); };
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The newest line is in sight; the first one is under the photo already.
  const count = turns.length + Number(mine !== null);
  useEffect(() => { if (count > 1 || helping) end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [count, phase.at, helping]);
  // Whoever speaks goes on speaking, whoever types goes on typing.
  const typed = turns.findLast((t) => t.by === 'me')?.aloud === false;
  const my = phase.at === 'turn' && !over;
  useEffect(() => { if (my) (typed || redo !== null ? field : speak).current?.focus({ preventScroll: true }); }, [my, typed, redo]);

  const send = async (line: string, aloud: boolean) => {
    const at = redo ?? round.turns.length;
    if (!letters(line)) return;
    silent();
    const control = new AbortController();
    stop.current = control;
    setMine({ at, text: line, aloud });
    setText('');
    setTrouble(null);
    setHelping(false);
    setPhase({ at: 'waiting' });
    let late = false;
    const timer = setTimeout(() => { late = true; control.abort(); }, GIVE_UP);
    try {
      const next = await api<TalkRound>('POST', `talk/${talk.id}/say`, { at, text: line, aloud }, control.signal);
      if (control.signal.aborted) return;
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
  const change = () => { stop.current?.abort(); setText(mine?.text ?? ''); setMine(null); setPhase({ at: 'turn' }); requestAnimationFrame(() => field.current?.focus()); };
  const sayAnew = () => {
    const at = round.turns.findLastIndex((t) => t.by === 'me');
    if (at < 0) return;
    silent();
    setText(round.turns[at]?.text ?? '');
    setRedo(at);
  };
  const keep = () => { setRedo(null); setText(''); };
  const resend = () => mine && void send(mine.text, mine.aloud);
  const cancel = () => { speech.cancel(); setPhase({ at: 'turn' }); };
  const usable = Boolean(speech.transcript.sure || speech.transcript.rest);
  const help = () => setHelping(!helping);
  const toggleFree = (on: boolean) => { setFree(on); localStorage.setItem(HANDS_FREE, on ? '1' : '0'); };

  const keys: Record<Phase['at'], Keys> = {
    turn: { Escape: redo === null ? onLeave : keep, 'Ctrl+KeyM': !over && listen, 'Ctrl+Slash': !over && help, Enter: over && onOver, 'Ctrl+Enter': said > 0 && redo === null && onOver },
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
        <Top label="Leave" onEnd={onLeave} esc={phase.at === 'turn' && redo === null}
          middle={<div className="segs" role="progressbar" aria-label="Goals reached" aria-valuenow={round.reached.length} aria-valuemin={0} aria-valuemax={scene.goals.length}>{scene.goals.map((g, i) => <i key={g}><b style={{ width: round.reached.includes(i) ? '100%' : 0 }} /></i>)}</div>}
          right={`${round.reached.length} of ${scene.goals.length} done`} />
        <Goals talk={talk} reached={round.reached} />
      </div>
      <main>
        <Place pictures={picturesOf(scene.image?.url ?? null, scene.title)} small><div className="cap own" {...own(native)}>{scene.place}</div></Place>
        <div className="talking">
          <ToUse talk={talk} fixes={lessonsOf(talk, round)} text={mineOf(turns)} />
          <ol className="bubbles" aria-label="The conversation">
            {turns.map((t, i) => (
              <li key={i} className={t.by}>
                {t.by === 'them' ? <><span className="who">{partner.name}</span><p><Sentence text={t.text} learning={learning} /></p><Hear text={t.text} learning={learning} label="Hear it again" /></>
                  : <><span className="sr">You</span><p lang={learning} dir="ltr">{t.text}</p>{i === lastMine && my && redo === null && <Button type="button" variant="ghost" size="icon" aria-label="Change what I said" title="Change what I said" onClick={sayAnew}><Icon name="edit" /></Button>}</>}
              </li>
            ))}
            {mine && <li className="me"><span className="sr">You</span><p lang={learning} dir="ltr">{mine.text}</p></li>}
            {phase.at === 'waiting' && <li className="them"><span className="who">{partner.name}</span><p className="dots" role="status"><span className="sr">{partner.name} is thinking</span><i /><i /><i /></p></li>}
          </ol>
        </div>
      </main>
      <div className="say">
        <div className="col">
          {over ? (
            <div className="acts"><p className="muted">{round.reached.length === scene.goals.length ? 'You got everything done.' : 'The conversation is over.'}</p><Button type="button" size="lg" autoFocus onClick={onOver}>See how it went<Key>Enter</Key></Button></div>
          ) : phase.at === 'listen' ? (
            <>
              <Listening transcript={speech.transcript} learning={learning} />
              <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={cancel}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!usable} onClick={speech.stop}>Send<Key>Enter</Key></Button></div>
            </>
          ) : phase.at === 'silence' ? (
            <div className="acts"><p className="muted" role="status">Nothing was heard.</p><Button type="button" variant="secondary" size="lg" onClick={() => setPhase({ at: 'turn' })}>Type instead<Key>Esc</Key></Button><Button type="button" size="lg" autoFocus onClick={listen}><Icon name="mic" />Try again<Key>Enter</Key></Button></div>
          ) : phase.at === 'waiting' ? (
            <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={change}>Change what I said<Key>Esc</Key></Button></div>
          ) : problem ? (
            <>
              <Trouble title={`${partner.name} didn’t hear that.`} fix={`${problem.title} ${problem.fix}`} />
              <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={change}>Change what I said<Key>Esc</Key></Button><Button type="button" size="lg" autoFocus onClick={resend}><Icon name="retry" />Try again<Key>Enter</Key></Button></div>
            </>
          ) : (
            <>
              {helping && <Help talk={talk} ideas={round.ideas} />}
              {trouble && <Trouble {...SPEECH[trouble]} />}
              <div className="line-in">
                <textarea ref={field} aria-label="Your line" rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_LINE} placeholder={redo === null ? `Or type in ${LEARNING_INFO[learning].name}` : 'Say it another way'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
                {text ? <Button type="button" size="lg" disabled={!letters(text)} onClick={() => void send(text.trim(), false)}>Send<Key>Enter</Key></Button>
                  : <Button ref={speak} type="button" size="lg" disabled={trouble === 'unsupported'} onClick={listen}><Icon name="mic" />Speak<Key>Ctrl M</Key></Button>}
              </div>
              <div className="under-say">
                <Button type="button" variant="ghost" aria-expanded={helping} onClick={help}><Icon name="hint" />{helping ? 'Hide help' : 'Help me'}<Key>Ctrl /</Key></Button>
                {redo === null && <label className="sm muted"><Checkbox checked={free} onCheckedChange={(on) => toggleFree(on === true)} />Listen after each line</label>}
                {redo !== null ? <Button type="button" variant="ghost" onClick={keep}>Keep the old line<Key>Esc</Key></Button>
                  : <Button type="button" variant="ghost" disabled={!said} onClick={onOver}>Finish<Key>Ctrl Enter</Key></Button>}
              </div>
            </>
          )}
        </div>
      </div>
      <div ref={end} />
    </div>
  );
}
