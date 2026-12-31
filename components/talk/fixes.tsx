'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { hasKeyboard, useKeys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { MAX_LINE, type Slip } from '@/lib/contract';
import { lower } from '@/lib/core/lower';
import { isRepaired, veiled, wordCount } from '@/lib/core/talk';
import { letters } from '@/lib/core/term';
import { Hear, Key, Mixed, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Listening } from '../review/listening';
import { ONE_SENTENCE, SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { Sentence } from '../sentence';
import { Repaired } from './feedback';
import { Top } from './parts';

/** A sentence with the part to look at underlined. */
function Under({ text, part }: { text: string; part: string }) {
  const at = lower(text).indexOf(lower(part));
  return at < 0 || part.length === text.length ? text : <>{text.slice(0, at)}<u>{text.slice(at, at + part.length)}</u>{text.slice(at + part.length)}</>;
}

// A lost answer only means that it is asked again.
const count = (id: string, right: boolean) => void api('POST', 'talk/slips', { id, right }).catch(() => {});

/** Old mistakes, one at a time: the learner sees the wrong sentence and says it right. No AI is needed for this. */
export function Fixes({ slips }: { slips: Slip[] }) {
  const router = useRouter();
  const [list] = useState(slips);
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'listen' | 'told' | 'repeat'>('ask');
  const [again, setAgain] = useState('');
  const [text, setText] = useState('');
  const [hint, setHint] = useState<0 | 1 | 2>(0);
  /** Which ones were right the first time. */
  const [right, setRight] = useState<ReadonlySet<string>>(new Set());
  /** After a wrong answer the sentence is said once more, right. */
  const [mended, setMended] = useState(false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [nothing, setNothing] = useState(false);
  /** A wrong answer is counted when the learner goes on: until then they may say that it was heard wrong. */
  const wrong = useRef<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const slip = list[at];
  /** The last answer was spoken. */
  const [aloud, setAloud] = useState(false);
  const tell = (said: string) => {
    if (!slip) return;
    if (phase === 'repeat') {
      if (isRepaired(said, slip)) setMended(true);
      setAgain(said);
      return setPhase('told');
    }
    const ok = isRepaired(said, slip);
    setText(said);
    if (ok) setRight(new Set([...right, slip.id]));
    setPhase('told');
    if (ok) count(slip.id, true); else wrong.current = slip.id;
  };
  const settle = () => { if (wrong.current) count(wrong.current, false); wrong.current = null; };
  const heardWrong = () => { if (!slip) return; wrong.current = null; count(slip.id, true); setRight(new Set([...right, slip.id])); next(); };
  const speech = useSpeech(slip?.learning ?? 'en', { onText: (s) => { if (phase === 'listen') setAloud(true); tell(s.slice(0, MAX_LINE)); }, onNothing: () => { setNothing(true); setPhase(phase === 'repeat' ? 'told' : 'ask'); }, onTrouble: (t) => { setTrouble(t); setPhase(phase === 'repeat' ? 'told' : 'ask'); } }, { ...ONE_SENTENCE, enough: (s) => slip !== undefined && wordCount(s) >= wordCount(slip.better) && isRepaired(s, slip) });
  const last = useRef(settle);
  useEffect(() => void (last.current = settle));
  useEffect(() => () => { hush(); last.current(); }, []);
  useEffect(() => { if (phase === 'ask' && hasKeyboard()) field.current?.focus(); }, [phase, at]);
  const leave = () => { flush(); router.push('/talk'); };
  const next = () => { hush(); settle(); setNothing(false); setAloud(false); setAt(at + 1); setPhase('ask'); setText(''); setAgain(''); setMended(false); setHint(0); window.scrollTo(0, 0); };
  const listen = () => { if (trouble === 'unsupported') return; setTrouble(null); setNothing(false); setPhase('listen'); speech.start(); };
  const repeat = () => { if (trouble === 'unsupported') return; setTrouble(null); setNothing(false); setPhase('repeat'); speech.start(); };
  const cancel = () => { speech.cancel(); setPhase(phase === 'repeat' ? 'told' : 'ask'); };
  const more = () => setHint(hint ? 2 : 1);
  const isRight = Boolean(slip && phase === 'told' && isRepaired(text, slip));
  // Said right after all: on to the next.
  const go = useRef(next);
  useEffect(() => void (go.current = next));
  useEffect(() => { if (!mended) return; const timer = setTimeout(() => go.current(), 1200); return () => clearTimeout(timer); }, [mended]);
  const heard = Boolean(speech.transcript.sure || speech.transcript.rest);
  useKeys(!slip ? { Enter: leave, Escape: leave } : phase === 'listen' || phase === 'repeat' ? { Escape: cancel, Enter: () => heard && speech.stop() } : { Escape: leave, Enter: phase === 'told' && (isRight || mended || trouble === 'unsupported' ? next : repeat), 'Ctrl+KeyM': phase === 'ask' && listen, 'Ctrl+Slash': phase === 'ask' && more });
  if (!slip)
    return (
      <div className="rv nofoot tk"><main className="mid" data-not-study=""><h1>{right.size === list.length ? 'All of them right' : right.size ? `${right.size} of ${list.length} right` : `You saw all ${list.length} again`}</h1><p className="muted mt-2">{right.size === list.length ? 'They come back in a few days, to make sure.' : right.size ? 'The others come back tomorrow.' : 'They come back tomorrow.'}</p><ul className="seen">{list.map((s) => <li key={s.id} className={right.has(s.id) ? 'ok' : undefined}>{right.has(s.id) ? <Icon name="check" /> : <Icon name="retry" />}<span lang={s.learning} dir="ltr">{s.better}</span></li>)}</ul><div className="acts"><Button type="button" size="lg" autoFocus onClick={leave}>Done<Key>Enter</Key></Button></div></main></div>
    );
  const { learning, native } = slip;
  return (
    <div className="rv nofoot tk alone-tk">
      <Top onEnd={leave} esc={phase === 'ask' || phase === 'told'} middle={<div className="bar" role="progressbar" aria-label="Sentences" aria-valuenow={at} aria-valuemin={0} aria-valuemax={list.length}><i style={{ width: `${(at / list.length) * 100}%` }} /></div>} right={`${at + 1} of ${list.length}`} />
      <main key={at}>
        {(phase === 'ask' || phase === 'listen') && <><p className="muted">You said this once. What is wrong with it?</p><p className="was" lang={learning} dir="ltr">{hint ? <Under text={slip.said} part={slip.from} /> : slip.said}</p></>}
        {phase === 'ask' && (
          <div className="col">
            {hint === 2 && <Own native={native} className="clue"><Mixed text={veiled(slip.why, slip.to)} card={slip} /></Own>}
            <label className="sr" htmlFor="right">The sentence, said right</label>
            <textarea id="right" ref={field} className="write" rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_LINE} placeholder="Say it right" value={text} onChange={(e) => { setText(e.target.value); setNothing(false); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (letters(text)) tell(text.trim()); else listen(); } }} />
            {trouble && <Trouble {...SPEECH[trouble]} />}
            {nothing && <p className="muted mt-4" role="status">Nothing was heard. Try again, or type it.</p>}
            <div className="acts">
              <Button type="button" variant="ghost" size="lg" onClick={() => tell('')}>I don’t know</Button>
              {hint < 2 && <Button type="button" variant="secondary" size="lg" onClick={more}><Icon name="hint" />{hint ? 'Tell me why' : 'Hint'}<Key>Ctrl /</Key></Button>}
              {text || trouble === 'unsupported' ? <Button type="button" size="lg" disabled={!letters(text)} onClick={() => tell(text.trim())}>Check<Key>Enter</Key></Button> : <Button type="button" size="lg" onClick={listen}><Icon name="mic" />Speak<Key>Ctrl M</Key></Button>}
            </div>
          </div>
        )}
        {phase === 'repeat' && <p className="said"><span lang={learning} dir="ltr">{slip.better}</span></p>}
        {(phase === 'listen' || phase === 'repeat') && <div className="col"><Listening transcript={speech.transcript} learning={learning} quiet={speech.quiet} /><div className="acts"><Button type="button" variant="secondary" size="lg" onClick={cancel}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!heard} onClick={speech.stop}>Stop<Key>Enter</Key></Button></div></div>}
        {phase === 'told' && (
          <div className="col">
            <h1 className="verdict" role="status" style={isRight ? undefined : { color: 'var(--ink)' }}>{isRight ? <><Icon name="check" />That’s right</> : 'Not yet'}</h1>
            {isRight ? <p className="said"><Sentence text={slip.better} learning={learning} /><Hear text={slip.better} learning={learning} /></p>
              : <>{text && <p className="muted mt-2">{aloud ? 'Heard' : 'You wrote'}: <span lang={learning} dir="ltr">{text}</span></p>}<p className="said" lang={learning} dir="ltr"><Repaired {...slip} /> <Hear text={slip.better} learning={learning} /></p></>}
            <Own native={native} className="clue"><Mixed text={slip.why} card={slip} /></Own>
            {(mended || again) && <p className="mt-4" role="status">{mended ? <b className="yes-it"><Icon name="check" />That’s it</b> : <><b className="font-medium">Almost.</b> Heard: <span lang={learning} dir="ltr">{again}</span></>}</p>}
            {trouble && <Trouble {...SPEECH[trouble]} />}
            {nothing && <p className="muted mt-4" role="status">Nothing was heard. Try again, or go on.</p>}
            <div className="acts">
              {!isRight && !mended && aloud && <Button type="button" variant="ghost" size="lg" onClick={heardWrong}>I said it right</Button>}
              {!isRight && !mended && trouble !== 'unsupported' ? <><Button type="button" variant="ghost" size="lg" onClick={next}>{at + 1 === list.length ? 'Finish' : 'Next'}</Button><Button type="button" size="lg" autoFocus onClick={repeat}><Icon name="mic" />Say it right<Key>Enter</Key></Button></>
                : <Button type="button" size="lg" autoFocus onClick={next}>{at + 1 === list.length ? 'Finish' : 'Next'}<Key>Enter</Key></Button>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
