'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { api, ApiError } from '@/lib/client/api';
import { chime } from '@/lib/client/fanfare';
import { useKeys, type Keys } from '@/lib/client/use-keys';
import { MAX_ANSWER, type Chapter, type CheckResult, type Choice, type ProviderId, type StoryRow } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { checkGap, gapsOf, shuffled, type Gap } from '@/lib/core/story';
import { letters } from '@/lib/core/term';
import { problemOf } from '@/lib/providers';
import type { Asked } from '../library/where';
import { Key, Mixed, Modal, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Result } from '../review/parts';
import { useShell } from '../shell';
import { Burst } from './confetti';
import { Tale } from './reader';

type Question = { kind: 'choice'; choice: Choice; at: number } | { kind: 'gap'; gap: Gap } | { kind: 'order' } | { kind: 'talk' };
type Tongue = Pick<StoryRow, 'learning' | 'native'>;
/** A question that went wrong, with its right answer: several lines when it is an order. */
export interface Missed { ask: string; answer: string[]; why: string | null }
interface Step { story: Tongue; /** How many were right before this one. */ rights: number; noun: string; /** Ends this question: whether it was right, or null when it does not count. */ onNext: (right: boolean | null, missed?: Missed) => void; onLook: () => void; onLeave: () => void; busy: boolean; where: Whereabouts }
/** Shows where a question is answered. Null for a story, which is read and not watched. */
type Whereabouts = ((asked: Asked) => ReactNode) | null;

const GAPS = 2;

/** The questions after a chapter, one at a time. They never change when a word is reviewed. */
export function Questions({ path, chapter, story, noun = 'story', look, where = null, provider, onBack, onDone }: { /** Where the open question is checked. */ path: string; chapter: Chapter; story: Tongue; /** What the questions are about. */ noun?: string; /** Its text, for another look. */ look?: ReactNode; where?: Whereabouts; provider: ProviderId; onBack: () => void; onDone: (score: { right: number; of: number }, missed: Missed[]) => void }) {
  const list = useMemo((): Question[] => {
    const [one, two] = chapter.choices.map((choice, i): Question => ({ kind: 'choice', choice, at: i }));
    const [first, second] = gapsOf(chapter, story.learning).slice(0, GAPS).map((gap): Question => ({ kind: 'gap', gap }));
    return [one, first, { kind: 'order' } as const, two, second, { kind: 'talk' } as const].filter((q) => q !== undefined);
  }, [chapter, story.learning]);
  const [at, setAt] = useState(0);
  const [score, setScore] = useState({ right: 0, of: 0 });
  const [missed, setMissed] = useState<Missed[]>([]);
  const [looking, setLooking] = useState(false);
  const question = list[at];
  if (!question) return null;
  const next = (right: boolean | null, wrong?: Missed) => {
    const all = right === false && wrong ? [...missed, wrong] : missed;
    setMissed(all);
    const now = right === null ? score : { right: score.right + Number(right), of: score.of + 1 };
    setScore(now);
    if (at + 1 === list.length) return onDone(now, all);
    setAt(at + 1);
    window.scrollTo(0, 0);
  };
  const step: Step = { story, rights: score.right, noun, onNext: next, onLook: () => setLooking(true), onLeave: onBack, busy: looking, where };
  return (
    <div className="rv nofoot quiz">
      <header className="top">
        <Button type="button" variant="ghost" aria-label={`Back to the ${noun}`} onClick={onBack}><Icon name="left" /><span className="t">Back to the {noun}</span><Key>Esc</Key></Button>
        <div className="segs" role="progressbar" aria-label="Questions" aria-valuenow={at} aria-valuemin={0} aria-valuemax={list.length}>{list.map((_, i) => <i key={i}><b style={{ width: i < at ? '100%' : 0 }} /></i>)}</div>
        <span className="sm muted num">{at + 1} of {list.length}</span>
      </header>
      <main key={at}>
        <div className="col">
          {question.kind === 'choice' ? <Choose {...step} choice={question.choice} at={question.at} />
            : question.kind === 'gap' ? <Fill {...step} gap={question.gap} />
            : question.kind === 'order' ? <Order {...step} events={chapter.events} />
            : <Talk {...step} path={path} question={chapter.talk} provider={provider} />}
        </div>
      </main>
      {looking && <Modal study title={`The ${noun}`} wide onClose={() => setLooking(false)}><div className="look">{look ?? <Tale chapter={chapter} learning={story.learning} />}</div></Modal>}
    </div>
  );
}

/** A right answer is heard, each one a little higher than the one before. */
function useChime(right: boolean, rights: number) {
  const { sounds } = useShell();
  useEffect(() => (right && sounds ? chime(rights) : undefined), [right, rights, sounds]);
}

/** What stands under every question: look it up or check, then the verdict and on to the next. */
function Foot({ noun, rights, missed, asked, checked, gave, ready, right, said, burst, where, onCheck, onGive, onNext, onLook, onLeave }: Pick<Step, 'noun' | 'rights' | 'onNext' | 'onLook' | 'onLeave' | 'where'> & { missed: Missed; asked: Asked; checked: boolean; /** The learner said they don't know it. */ gave: boolean; ready: boolean; right: boolean; said: ReactNode; /** For a question without one right place of its own. */ burst?: boolean; onCheck: () => void; onGive: () => void }) {
  const [showing, setShowing] = useState(false);
  useChime(checked && right, rights);
  useKeys({ Escape: onLeave, Enter: checked ? () => onNext(right, missed) : ready && onCheck });
  return (
    <>
      {checked && <div className={right ? 'told-you yes' : 'told-you'} role="status"><p className="verdict">{right && <Icon name="check" />}{right && burst && <Burst />}{right ? 'Right' : gave ? 'Here is the answer' : 'Not this time'}</p>{said}</div>}
      {checked && where && (gave || showing) && where(asked)}
      <div className="acts">
        {checked && !right && !gave && !showing && where && <Button type="button" variant="secondary" size="lg" onClick={() => setShowing(true)}><Icon name="play" />Show me where</Button>}
        {checked ? <Button key="n" type="button" size="lg" autoFocus onClick={() => onNext(right, missed)}>Next<Key>Enter</Key></Button> : (
          <>
            <Button type="button" variant="ghost" size="lg" onClick={onGive}>I don’t know</Button>
            <Button type="button" variant="secondary" size="lg" className="to-look" aria-label={`Look at the ${noun}`} onClick={onLook}><Icon name="reading" /><span className="t">Look at the {noun}</span></Button>
            <Button key="c" type="button" size="lg" disabled={!ready} onClick={onCheck}>Check<Key>Enter</Key></Button>
          </>
        )}
      </div>
    </>
  );
}

function Choose({ choice: { ask, options, right, why }, at, story, busy, ...step }: Step & { choice: Choice; at: number }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [gave, setGave] = useState(false);
  const pick = (i: number) => !checked && !busy && setChosen(i);
  useKeys({ Digit1: () => pick(0), Digit2: () => pick(1), Digit3: () => pick(2) });
  return (
    <>
      <h1 lang={story.learning}>{ask}</h1>
      <RadioGroup className="answers" lang={story.learning} aria-label={ask} disabled={checked} value={chosen === null ? '' : String(chosen)} onValueChange={(v) => pick(Number(v))}>
        {options.map((o, i) => (
          <RadioCard key={i} value={String(i)} data-is={checked ? (i === right ? 'right' : i === chosen ? 'wrong' : 'other') : undefined}>
            <span className="n">{checked && i === right ? <Icon name="check" /> : checked && i === chosen ? <Icon name="x" /> : i + 1}{checked && i === right && chosen === right && <Burst />}</span>{o}
          </RadioCard>
        ))}
      </RadioGroup>
      <Foot {...step} missed={{ ask, answer: [options[right] ?? ''], why }} asked={{ kind: 'choice', at }} checked={checked} gave={gave} ready={chosen !== null} right={chosen === right} onCheck={() => setChecked(true)} onGive={() => { setChosen(null); setGave(true); setChecked(true); }} said={<Own native={story.native}><Mixed text={why} card={story} /></Own>} />
    </>
  );
}

function Fill({ gap, story: { learning, native }, busy: _, ...step }: Step & { gap: Gap }) {
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'ask' | 'gave' | ReturnType<typeof checkGap>>('ask');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const ready = Boolean(letters(typed));
  const check = () => setState(checkGap(gap, typed, learning));
  const checked = state !== 'ask';
  const right = state === 'right' || state === 'form';
  return (
    <>
      <h1 className="task">Which word is missing?</h1>
      <p className="gapped" lang={learning}>
        {gap.before}
        {checked ? <strong className={right ? 'right' : 'mark in'}>{gap.word}{right && <Burst />}</strong>
          : <input ref={field} aria-label="The missing word" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={60} style={{ width: `${Math.max(gap.word.length, typed.length) + 2}ch` }} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ready && !e.nativeEvent.isComposing) { e.preventDefault(); check(); } }} />}
        {gap.after}
      </p>
      <p className="hint-line"><span className="sm muted">It means</span> <Own as="span" native={native}>{gap.native}</Own></p>
      <Foot {...step} missed={{ ask: `${gap.before}…${gap.after}`, answer: [gap.word], why: null }} asked={{ kind: 'gap', gap }} checked={checked} gave={state === 'gave'} ready={ready} right={right} onCheck={check} onGive={() => setState('gave')}
        said={state === 'form' ? <p>That is the word. Here it has the form “<span lang={learning}>{gap.word}</span>”.</p> : state === 'wrong' ? <p>You wrote “<span lang={learning}>{typed.trim()}</span>”.</p> : null} />
    </>
  );
}

function Order({ events, story: { learning }, busy: _, ...step }: Step & { events: string[] }) {
  const [shown] = useState(() => shuffled(events.length));
  /** Events in the order they were tapped. */
  const [picked, setPicked] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [gave, setGave] = useState(false);
  const toggle = (e: number) => setPicked(picked.includes(e) ? picked.filter((p) => p !== e) : [...picked, e]);
  const ready = picked.length === events.length;
  const right = ready && picked.every((e, i) => e === i);
  return (
    <>
      <h1>{step.noun === 'story' ? 'What happened first?' : 'What came first?'}</h1>
      <p className="muted mt-2">{checked ? `This is the order in the ${step.noun}.` : `Tap them in the order they ${step.noun === 'story' ? 'happened' : 'came up'}.`}</p>
      <ol className="answers" lang={learning}>
        {(checked ? events.map((_e, i) => i) : shown).map((e) => {
          const place = picked.indexOf(e);
          return (
            <li key={e}>
              <button type="button" className="choice" disabled={checked} data-state={place >= 0 && !checked ? 'checked' : undefined} data-is={checked ? (gave || place === e ? 'right' : 'wrong') : undefined}
                aria-label={`${events[e]}${place >= 0 ? `, number ${place + 1}` : ''}`} onClick={() => toggle(e)}
                onKeyDown={(k) => { if (k.key === 'Enter' && ready) { k.preventDefault(); setChecked(true); } }}>
                <span className="n">{checked ? e + 1 : place >= 0 ? place + 1 : ''}</span><span className="flex-1">{events[e]}</span>{checked && !gave && place !== e && <span className="sm muted" lang="en">you said {place + 1}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <Foot {...step} missed={{ ask: `The order in the ${step.noun}`, answer: events, why: null }} asked={{ kind: 'order' }} checked={checked} gave={gave} ready={ready} right={right} burst onCheck={() => setChecked(true)} onGive={() => { setPicked([]); setGave(true); setChecked(true); }} said={null} />
    </>
  );
}

/** What went wrong, to read once more under the score. */
export function MissedList({ missed, story: { learning, native } }: { missed: Missed[]; story: Tongue }) {
  if (!missed.length) return null;
  return (
    <section className="met missed">
      <h2>{missed.length === 1 ? 'The one to look at again' : 'The ones to look at again'}</h2>
      <ul className="rows">
        {missed.map(({ ask, answer, why }) => (
          <li key={ask}>
            <p className="muted" lang={learning}>{ask}</p>
            {answer.length > 1 ? <ol lang={learning}>{answer.map((a) => <li key={a}>{a}</li>)}</ol> : <p className="is-right" lang={learning}><Icon name="check" />{answer[0]}</p>}
            {why && <Own native={native} className="sm muted"><Mixed text={why} card={{ learning, native }} /></Own>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const GIVE_UP = 30_000;

function Talk({ path, question, story, noun, rights, provider, onNext, onLook, onLeave }: Step & { path: string; question: string; provider: ProviderId }) {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<{ at: 'ask' | 'checking' } | { at: 'failed'; reason: Reason | undefined } | { at: 'result'; result: CheckResult }>({ at: 'ask' });
  const field = useRef<HTMLTextAreaElement>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => { field.current?.focus(); return () => stop.current?.abort(); }, []);
  const ready = Boolean(letters(text)) && phase.at !== 'checking';
  const check = async () => {
    if (!ready) return;
    const control = new AbortController();
    stop.current = control;
    setPhase({ at: 'checking' });
    let late = false;
    const timer = setTimeout(() => { late = true; control.abort(); }, GIVE_UP);
    try {
      setPhase({ at: 'result', result: await api<CheckResult>('POST', path, { answer: text }, control.signal) });
    } catch (e) {
      if (late || !control.signal.aborted) setPhase({ at: 'failed', reason: late ? 'timeout' : e instanceof ApiError ? e.reason : undefined });
    } finally {
      clearTimeout(timer);
    }
  };
  const finish = () => onNext(null);
  const result = phase.at === 'result' ? phase.result : null;
  const right = result?.verdict === 'correct';
  useChime(right, rights);
  const keys: Keys = { Escape: onLeave, Enter: result ? finish : phase.at === 'failed' && check };
  useKeys(keys);
  const problem = phase.at === 'failed' ? problemOf(phase.reason, provider) : null;
  return (
    <>
      <h1 lang={story.learning}>{question}</h1>
      {!result && (
        <>
          <p className="muted mt-2">There is no wrong opinion. Only your sentences are checked.</p>
          <textarea ref={field} aria-label="Your answer" className="write" rows={1} lang={story.learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_ANSWER} placeholder="Two or three sentences are enough" readOnly={phase.at === 'checking'} value={text}
            style={text.length > 60 ? { fontSize: 'var(--text-xl)' } : undefined} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void check(); } }} />
          {phase.at === 'checking' && <><div className="line" aria-hidden="true"><i /></div><p className="live" role="status">Checking your sentences</p></>}
          {problem && <Trouble title="Your answer wasn’t checked." fix={`${problem.title} ${problem.fix}`} />}
        </>
      )}
      {right && <span className="burst-at"><Burst /></span>}
      {result && <Result result={result} data={{ ...story, term: '' }} />}
      <div className="acts">
        {result ? <Button key="d" type="button" size="lg" autoFocus onClick={finish}>Finish<Key>Enter</Key></Button> : (
          <>
            <Button type="button" variant="ghost" size="lg" onClick={finish}>Skip</Button>
            <Button type="button" variant="secondary" size="lg" onClick={onLook}><Icon name="reading" /><span className="t">Look at the {noun}</span></Button>
            <Button type="button" size="lg" disabled={!ready} onClick={check}>{phase.at === 'failed' ? 'Try again' : 'Check'}<Key>Enter</Key></Button>
          </>
        )}
      </div>
    </>
  );
}
