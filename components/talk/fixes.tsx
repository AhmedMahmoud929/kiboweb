'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { useKeys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { MAX_LINE, type Slip } from '@/lib/contract';
import { isRepaired } from '@/lib/core/talk';
import { letters } from '@/lib/core/term';
import { Hear, Key, Mixed, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Listening } from '../review/listening';
import { SPEECH, useSpeech, type SpeechTrouble } from '../review/use-speech';
import { Sentence } from '../sentence';
import { Repaired } from './feedback';
import { Top } from './parts';

/** Old mistakes, one at a time: the learner sees the wrong sentence and says it right. No AI is needed for this. */
export function Fixes({ slips }: { slips: Slip[] }) {
  const router = useRouter();
  const [list] = useState(slips);
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'listen' | 'told'>('ask');
  const [text, setText] = useState('');
  const [hint, setHint] = useState(false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [score, setScore] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const slip = list[at];
  const tell = (said: string) => {
    if (!slip) return;
    const right = isRepaired(said, slip);
    setText(said);
    setScore(score + Number(right));
    setPhase('told');
    // A lost answer only means that it is asked again.
    api('POST', 'talk/slips', { id: slip.id, right }).catch(() => {});
  };
  const speech = useSpeech(slip?.learning ?? 'en', { onText: (s) => tell(s.slice(0, MAX_LINE)), onNothing: () => setPhase('ask'), onTrouble: (t) => { setTrouble(t); setPhase('ask'); } });
  useEffect(() => () => void hush(), []);
  useEffect(() => { if (phase === 'ask') field.current?.focus(); }, [phase, at]);
  const leave = () => { flush(); router.push('/talk'); };
  const next = () => { hush(); setAt(at + 1); setPhase('ask'); setText(''); setHint(false); window.scrollTo(0, 0); };
  const listen = () => { if (trouble === 'unsupported') return; setTrouble(null); setPhase('listen'); speech.start(); };
  const cancel = () => { speech.cancel(); setPhase('ask'); };
  const heard = Boolean(speech.transcript.sure || speech.transcript.rest);
  useKeys(!slip ? { Enter: leave, Escape: leave } : phase === 'listen' ? { Escape: cancel, Enter: () => heard && speech.stop() } : { Escape: leave, Enter: phase === 'told' && next, 'Ctrl+KeyM': phase === 'ask' && listen, 'Ctrl+Slash': phase === 'ask' && (() => setHint(true)) });
  if (!slip)
    return (
      <div className="rv nofoot tk"><main className="mid"><h1>{score === list.length ? 'All of them right' : `${score} of ${list.length} right`}</h1><p className="muted mt-2">{score === list.length ? 'They come back in a few days, to make sure.' : 'The others come back tomorrow.'}</p><div className="acts"><Button type="button" size="lg" autoFocus onClick={leave}>Done<Key>Enter</Key></Button></div></main></div>
    );
  const { learning, native } = slip;
  const right = phase === 'told' && isRepaired(text, slip);
  return (
    <div className="rv nofoot tk alone-tk">
      <Top onEnd={leave} esc={phase !== 'listen'} middle={<div className="bar" role="progressbar" aria-label="Sentences" aria-valuenow={at} aria-valuemin={0} aria-valuemax={list.length}><i style={{ width: `${(at / list.length) * 100}%` }} /></div>} right={`${at + 1} of ${list.length}`} />
      <main key={at}>
        {phase !== 'told' && <><p className="muted">You said this once. What is wrong with it?</p><p className="was" lang={learning} dir="ltr">{slip.said}</p></>}
        {phase === 'ask' && (
          <div className="col">
            {hint && <Own native={native} className="clue"><Mixed text={slip.why} card={slip} /></Own>}
            <label className="sr" htmlFor="right">The sentence, said right</label>
            <textarea id="right" ref={field} className="write" rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_LINE} placeholder="Say it right" value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (letters(text)) tell(text.trim()); } }} />
            {trouble && <Trouble {...SPEECH[trouble]} />}
            <div className="acts">
              <Button type="button" variant="ghost" size="lg" onClick={() => tell('')}>I don’t know</Button>
              {!hint && <Button type="button" variant="secondary" size="lg" onClick={() => setHint(true)}><Icon name="hint" />Hint<Key>Ctrl /</Key></Button>}
              {text || trouble === 'unsupported' ? <Button type="button" size="lg" disabled={!letters(text)} onClick={() => tell(text.trim())}>Check<Key>Enter</Key></Button> : <Button type="button" size="lg" onClick={listen}><Icon name="mic" />Speak<Key>Ctrl M</Key></Button>}
            </div>
          </div>
        )}
        {phase === 'listen' && <div className="col"><Listening transcript={speech.transcript} learning={learning} /><div className="acts"><Button type="button" variant="secondary" size="lg" onClick={cancel}>Cancel<Key>Esc</Key></Button><Button type="button" size="lg" disabled={!heard} onClick={speech.stop}>Stop<Key>Enter</Key></Button></div></div>}
        {phase === 'told' && (
          <div className="col">
            <h1 className="verdict" role="status" style={right ? undefined : { color: 'var(--ink)' }}>{right ? <><Icon name="check" />That’s right</> : 'Not yet'}</h1>
            {right ? <p className="said"><Sentence text={slip.better} learning={learning} /><Hear text={slip.better} learning={learning} /></p>
              : <>{text && <p className="muted mt-2">You said: <span lang={learning} dir="ltr">{text}</span></p>}<p className="said" lang={learning} dir="ltr"><Repaired {...slip} /> <Hear text={slip.better} learning={learning} /></p></>}
            <Own native={native} className="clue"><Mixed text={slip.why} card={slip} /></Own>
            <div className="acts"><Button type="button" size="lg" autoFocus onClick={next}>{at + 1 === list.length ? 'Finish' : 'Next'}<Key>Enter</Key></Button></div>
          </div>
        )}
      </main>
    </div>
  );
}
