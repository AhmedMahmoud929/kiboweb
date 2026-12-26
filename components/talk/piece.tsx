'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { hasKeyboard, useKeys, type Keys } from '@/lib/client/use-keys';
import { count } from '@/lib/client/format';
import { touch } from '@/lib/client/clock';
import { hush } from '@/lib/client/voice';
import { MAX_PIECE, type TalkRound, type TalkRow } from '@/lib/contract';
import { isMended, wordCount } from '@/lib/core/talk';
import { TELL_ROUNDS, timeOf, wordsOf } from '@/lib/core/talk-sizes';
import { letters } from '@/lib/core/term';
import { LEARNING_INFO } from '@/lib/languages';
import { Hear, Key, Mixed, own, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Bars } from '../review/listening';
import { SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { Sentence } from '../sentence';
import { Repaired } from './feedback';
import { Help } from './help';
import { bySentence, Goals, lessonsOf, mineOf, Missing, Top, ToUse } from './parts';
import { clockOf } from './words';

/** So few can be said again. */
const FEW_WORDS = 8;

export interface Piece { text: string; seconds: number; check: boolean; aloud: boolean }
interface Props { talk: TalkRow; round: TalkRound; /** Begins at once, after counting down. */ go?: boolean; /** What was made before the feedback failed. */ kept: Piece | null; onLeave: () => void; onDone: (piece: Piece) => void }

/** Talking alone against the clock: the same talk three times, each time in less. Feedback comes after the first and the last. */
export function Tell({ talk, round, go = false, kept, onLeave, onDone }: Props) {
  const { learning, scene, level } = talk;
  const turn = ((round.number - 1) % TELL_ROUNDS) + 1;
  const time = timeOf(level, turn);
  /** Whoever typed the last time types again. */
  const before = talk.rounds.findLast((r) => r.number < round.number);
  const [phase, setPhase] = useState<'ready' | 'count' | 'listen' | 'read'>(kept || (turn > 1 && !go && before?.turns.at(-1)?.aloud === false) ? 'read' : go ? 'count' : 'ready');
  const [text, setText] = useState(kept?.text ?? '');
  const [seconds, setSeconds] = useState(kept?.seconds ?? 0);
  const [spoken, setSpoken] = useState(kept?.aloud ?? false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [nothing, setNothing] = useState(false);
  const [helping, setHelping] = useState(false);
  const began = useRef(0);
  /** The second time was broken off: what was said waits to be used or said anew. */
  const held = useRef(false);
  /** The idea that helps on when the learner is stuck: another one each time. */
  const [nudge, setNudge] = useState(-1);
  const [three, setThree] = useState(3);
  const speech = useSpeech(learning, {
    // Until the last word: the silence after it says nothing about the speed.
    onText: (words, heardAt) => {
      const said = words.slice(0, MAX_PIECE);
      const took = Math.max(1, Math.round((heardAt - began.current) / 1000));
      setText(said);
      setSeconds(took);
      setSpoken(true);
      if (held.current) return setPhase('ready');
      setPhase('read');
      // Nobody gives feedback on the second time, so there is nothing to put right in it.
      if (turn === 2) onDone({ text: said, seconds: took, check: false, aloud: true });
    },
    onNothing: () => { setNothing(true); setPhase('ready'); },
    onTrouble: (t) => { setTrouble(t); setPhase('ready'); },
  }, { patience: Infinity, first: 15_000 });
  useEffect(() => { if (speech.quiet === 'slow') setNudge((n) => n + 1); }, [speech.quiet]);
  const idea = scene.ideas[Math.max(0, nudge) % Math.max(1, scene.ideas.length)];
  const [passed, setPassed] = useState(0);
  const stop = speech.stop;
  const latest = useRef(stop);
  useEffect(() => void (latest.current = stop));
  useEffect(() => {
    if (phase !== 'listen') return;
    const timer = setInterval(() => {
      const now = (Date.now() - began.current) / 1000;
      setPassed(now);
      touch();
      if (now >= time) { clearInterval(timer); latest.current(); }
    }, 250);
    return () => clearInterval(timer);
  }, [phase, time]);
  useEffect(() => () => void hush(), []);
  const start = () => { if (trouble === 'unsupported') return; setTrouble(null); setNothing(false); setHelping(false); setPassed(0); held.current = false; began.current = Date.now(); setPhase('listen'); speech.start(); };
  const begin = useRef(start);
  useEffect(() => void (begin.current = start));
  useEffect(() => {
    if (phase !== 'count') return;
    if (!three) return begin.current();
    const timer = setTimeout(() => setThree(three - 1), 900);
    return () => clearTimeout(timer);
  }, [phase, three]);
  const again = () => { if (trouble === 'unsupported') return; setThree(3); setPhase('count'); };
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (said.current) said.current.scrollTop = said.current.scrollHeight; }, [speech.transcript]);
  const cancel = () => {
    // A press by mistake does not throw a talk away.
    if (wordCount(`${speech.transcript.sure} ${speech.transcript.rest}`) > FEW_WORDS) { held.current = turn === 2; return stop(); }
    speech.cancel();
    setPhase('ready');
  };
  const type = () => { setSpoken(false); setSeconds(0); setPhase('read'); };
  const paper = useRef<HTMLTextAreaElement>(null);
  // On a phone the keyboard would cover what is there to be read.
  useEffect(() => { if (phase === 'read' && (!spoken || hasKeyboard())) paper.current?.focus(); }, [phase, spoken]);
  const heard = Boolean(speech.transcript.sure || speech.transcript.rest);
  const usable = Boolean(letters(text));
  const done = () => usable && onDone({ text: text.trim(), seconds, check: turn !== 2, aloud: spoken });
  const keys: Record<typeof phase, Keys> = {
    ready: { Escape: onLeave, Enter: again, 'Ctrl+Slash': () => setHelping(!helping) },
    count: { Escape: () => setPhase('ready') },
    listen: { Escape: cancel, Enter: () => heard && stop() },
    read: { Escape: () => setPhase('ready'), 'Ctrl+Enter': done, 'Ctrl+KeyM': start },
  };
  useKeys(keys[phase]);
  const left = Math.max(0, Math.ceil(time - passed));
  return (
    <div className="rv nofoot tk alone-tk">
      <Top label="Leave" onEnd={onLeave} esc={phase === 'ready'} middle={<div className="segs" role="progressbar" aria-label="Times" aria-valuenow={turn - 1} aria-valuemin={0} aria-valuemax={TELL_ROUNDS}>{Array.from({ length: TELL_ROUNDS }, (_, i) => <i key={i}><b style={{ width: i < turn - 1 ? '100%' : 0 }} /></i>)}</div>} right={`${turn} of ${TELL_ROUNDS}`} />
      <main className={phase === 'listen' ? 'talks-now' : undefined}>
        <h1 className="question"><Sentence text={scene.opener} learning={learning} /></h1>
        {phase !== 'read' && <Goals told={phase === 'ready'} talk={talk} reached={[]} />}
        {phase !== 'read' && turn > 1 && <Missing talk={talk} before={round.number} label="Missing last time" />}
        {phase !== 'read' && <ToUse talk={talk} fixes={lessonsOf(talk, round)} text={phase === 'listen' ? `${speech.transcript.sure} ${speech.transcript.rest}` : ''} />}
        {phase === 'count' && <><p className="countdown num" role="timer" aria-label="Starts in">{three || 'Go'}</p><div className="acts"><Button type="button" variant="secondary" size="lg" onClick={() => setPhase('ready')}>Not yet<Key>Esc</Key></Button></div></>}
        {phase === 'ready' && (
          <>
            {trouble && <Trouble {...SPEECH[trouble]} />}
            {nothing && <p className="muted mt-5" role="status">Nothing was heard. Move closer to the microphone and try again.</p>}
            <div className="acts">
              {turn === 2 && spoken && usable ? <Button type="button" variant="ghost" size="lg" onClick={done}>Use what I said</Button> : <Button type="button" variant={trouble === 'unsupported' ? 'default' : 'ghost'} size="lg" onClick={type}>Type instead</Button>}
              <Button type="button" variant="secondary" size="lg" aria-expanded={helping} onClick={() => setHelping(!helping)}><Icon name="hint" />{helping ? 'Hide help' : 'Help me'}<Key>Ctrl /</Key></Button>
              {trouble !== 'unsupported' && <Button type="button" size="lg" autoFocus onClick={again}><Icon name="mic" />Talk for {clockOf(time)}<Key>Enter</Key></Button>}
            </div>
            {helping && <Help talk={talk} ideas={scene.ideas} />}
            <p className="sm muted mt-5">{turn === 1 ? 'You’ll say it three times, each time in less. Don’t stop for mistakes.' : turn === 2 ? 'The same talk, with less time. Skip what isn’t needed.' : 'The last time. Say it as if you told it a hundred times.'}</p>
          </>
        )}
        {phase === 'listen' && (
          <>
            <p className="countdown num" role="timer" aria-label="Time left">{clockOf(left)}</p>
            <div className="bar wide" aria-hidden="true"><i style={{ width: `${Math.min(100, (passed / time) * 100)}%` }} /></div>
            <p className="live"><Bars />{speech.quiet === 'slow' ? <>Take your time.{idea && <> <span lang={learning}>{idea.start.replace(/[.…\s]+$/, '')} …</span></>}</> : <>Listening. Speak in {LEARNING_INFO[learning].name}.</>}</p>
            <p className="heard" ref={said} lang={learning} dir="ltr">{heard ? <>{speech.transcript.sure} <span className="muted">{speech.transcript.rest}</span></> : <span className="muted" lang="en">Start with the first point</span>}</p>
            <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={cancel}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!heard} onClick={stop}>I’m done<Key>Enter</Key></Button></div>
          </>
        )}
        {phase === 'read' && (
          <>
            <label className="sm muted mt-6" htmlFor="piece">{spoken ? 'Fix any word that was heard wrong. Leave your own mistakes.' : `Type what you would say in ${clockOf(time)}.`}</label>
            <textarea id="piece" ref={paper} className="field paper" lang={learning} dir="ltr" spellCheck={false} maxLength={MAX_PIECE} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="acts">
              <Button type="button" variant="secondary" size="lg" disabled={trouble === 'unsupported'} onClick={start}><Icon name="mic" />Start over<Key>Ctrl M</Key></Button>
              <Button type="button" size="lg" disabled={!usable} onClick={done}>{turn === 2 ? 'Go on' : 'Get feedback'}<Key>Ctrl Enter</Key></Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

const draftKey = (id: string) => `draft:talk:${id}`;

/** Writing a text, and then a better one with the repairs beside it. */
export function Write({ talk, round, kept, onLeave, onDone }: Props) {
  const { learning, native, scene, level } = talk;
  const old = talk.rounds.findLast((r) => r.number < round.number);
  const fixes = lessonsOf(talk, round);
  const [text, setText] = useState(kept?.text ?? (old ? mineOf(old.turns) : ''));
  const [helping, setHelping] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const free = !scene.place;
  useEffect(() => { const draft = localStorage.getItem(draftKey(round.id)); if (draft && !kept) setText(draft); field.current?.focus(); }, [round.id, kept]);
  const write = (value: string) => { setText(value); if (value) localStorage.setItem(draftKey(round.id), value); else localStorage.removeItem(draftKey(round.id)); };
  const n = wordCount(text);
  const usable = Boolean(letters(text));
  const done = () => { if (usable) onDone({ text: text.trim(), seconds: 0, check: !fixes.length, aloud: false }); };
  useKeys({ Escape: onLeave, 'Ctrl+Enter': done, 'Ctrl+Slash': () => setHelping(!helping) });
  const left = bySentence(fixes).filter((group) => !group.every((f) => isMended(text, f))).length;
  return (
    <div className="rv nofoot tk alone-tk">
      <Top label="Leave" onEnd={onLeave} middle={<span className="sm muted" lang={learning}>{scene.title}</span>} right={free ? count(n, 'word') : `${n} of about ${wordsOf(level)}`} />
      <main>
        {free ? <h1>{fixes.length ? 'Repair your text' : 'Write or paste anything'}</h1> : <Own native={native} className="brief">{scene.place}</Own>}
        {scene.opener && <div className="letter"><span className="who">{scene.partner?.name}</span><p><Sentence text={scene.opener} learning={learning} /></p><Hear text={scene.opener} learning={learning} label="Hear the message" /></div>}
        {!fixes.length && (scene.goals.length > 0 || scene.words.length > 0) && <div className="plan"><Goals told talk={talk} reached={[]} /><ToUse talk={talk} fixes={[]} text={text} /></div>}
        {fixes.length > 0 && <Missing talk={talk} before={round.number} label="Still missing" />}
        {fixes.length > 0 && (
          <ol className="mend small" aria-label="What to repair">
            {bySentence(fixes).map((group) => { const [f] = group; const ok = group.every((one) => isMended(text, one)); return <li key={f.id} className={ok ? 'ok' : undefined}><p className="its" lang={learning} dir="ltr">{ok && <Icon name="check" />}<Repaired {...f} /></p>{group.map((one) => <Own key={one.id} native={native} className="sm muted"><Mixed text={one.why} card={talk} /></Own>)}</li>; })}
          </ol>
        )}
        <label className="sr" htmlFor="piece">Your text</label>
        <textarea id="piece" ref={field} className="field paper" lang={learning} dir="ltr" spellCheck={false} maxLength={MAX_PIECE} placeholder={`Write in ${LEARNING_INFO[learning].name}`} value={text} onChange={(e) => write(e.target.value)} />
        {fixes.length > 0 && <p className="sm muted mt-3" role="status">{left ? `${left} left to repair` : 'All repaired'}</p>}
        <div className="acts">
          <Button type="button" variant="secondary" size="lg" aria-expanded={helping} onClick={() => setHelping(!helping)}><Icon name="hint" />{helping ? 'Hide help' : 'Help me'}<Key>Ctrl /</Key></Button>
          <Button type="button" size="lg" disabled={!usable} onClick={done}>{fixes.length ? 'Save my version' : 'Get feedback'}<Key>Ctrl Enter</Key></Button>
        </div>
        {helping && <Help talk={talk} ideas={fixes.length ? [] : scene.ideas} onStart={text ? undefined : (start) => { setHelping(false); write(start); requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(start.length, start.length); }); }} />}
      </main>
    </div>
  );
}
export const clearDraft = (id: string) => localStorage.removeItem(draftKey(id));
