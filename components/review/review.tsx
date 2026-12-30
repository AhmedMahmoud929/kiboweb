'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError, messageOf } from '@/lib/client/api';
import { flush, studiedSeconds } from '@/lib/client/clock';
import { dayLabel } from '@/lib/client/format';
import { useKeys, type Keys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { plain } from '@/lib/core/answers';
import { pictureAt } from '@/lib/core/drawing';
import { frameText } from '@/lib/core/frame';
import { MAX_ANSWER, RATING_NAMES, type CheckResult, type ProviderId, type QueueItem, type Rating } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { mend } from '@/lib/core/heard';
import { kindOf } from '@/lib/core/kinds';
import { hintSteps, sentenceStart, type HintStep } from '@/lib/core/hints';
import { suggestRating } from '@/lib/core/suggest';
import { LEARNING_INFO, tongueOf } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Icon } from '../icon';
import { KindTag } from '../kind';
import { Scene } from '../scene';
import { Moment, Sentence } from '../sentence';
import { useShell } from '../shell';
import { altOf, Key, own, Trouble } from '../common';
import { Counts } from '../counts';
import { Ask, useQuestions } from './ask';
import { Finish, type Done } from './finish';
import { MisheardWords } from './heard';
import { Listening } from './listening';
import { AskLine, GivenUp, Grades, Hints, Result } from './parts';
import { SPEECH, useSpeech, type SpeechTrouble } from './use-speech';

const SLOW = 8_000;
const GIVE_UP = 30_000;

/** What is under the photo. The photo, the situation and the answer field stay the same elements all along. */
type Phase =
  | { at: 'ask' | 'listen' | 'silence' | 'checking' | 'slow' | 'compare' | 'answer' }
  | { at: 'failed'; reason: Reason | undefined }
  | { at: 'result'; result: CheckResult };

/** The first answer to a card that is being answered again. Its grade is for this one: the second time, the answer was just read. */
interface First { result: CheckResult; text: string; hints: number; covered: ReadonlySet<HintStep>; aloud: boolean; /** How often it was started again. */ tries: number }

const comesBack = (time: number) => {
  const label = dayLabel(time);
  return label === 'Tomorrow' ? 'tomorrow' : `on ${label}`;
};
const draftKey = (id: string) => `draft:${id}`;
const readDraft = (id: string) => (typeof window === 'undefined' ? '' : localStorage.getItem(draftKey(id)) ?? '');

/** `only` is one word that is practised for its own sake: nothing about it is saved. */
export function Review({ queue: initial, provider, only = false }: { queue: QueueItem[]; provider: ProviderId; only?: boolean }) {
  const router = useRouter();
  const { toast } = useShell();
  // The page may be drawn again with a shorter list; the session keeps the one it started with. A skipped card goes to its end.
  const [queue, setQueue] = useState(initial);
  /** Skipped cards, with the hints that were open: a hint that was read still counts when the card comes back. */
  const [skipped, setSkipped] = useState<ReadonlyMap<string, number>>(new Map());
  /** Cards that were given up. Each comes once more at the end, without another grade. */
  const [given, setGiven] = useState<ReadonlySet<string>>(new Set());
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<Phase>({ at: 'ask' });
  const [text, setText] = useState('');
  const [hints, setHints] = useState(0);
  const [covered, setCovered] = useState<ReadonlySet<HintStep>>(new Set());
  const [heard, setHeard] = useState(false);
  const [trouble, setTrouble] = useState<SpeechTrouble | null>(null);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<Done[]>([]);
  const [ended, setEnded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [first, setFirst] = useState<First | null>(null);
  const [asking, setAsking] = useState(false);
  /** Takes the last grade back. */
  const takeBack = useRef<(() => void) | null>(null);
  const [started] = useState(studiedSeconds);
  const field = useRef<HTMLTextAreaElement>(null);
  const page = useRef<HTMLElement>(null);
  const checking = useRef<AbortController | null>(null);
  /** The card whose answer was spoken. */
  const spoken = useRef('');

  const item = queue[Math.min(at, queue.length - 1)];
  if (!item) throw new Error('nothing to review');
  const { data, hidden } = item;
  const situation = data.situations[item.situation] ?? data.situations[0];
  if (!situation) throw new Error('a card without a situation');
  const image = pictureAt(data, situation);
  const steps = hintSteps(hidden, sentenceStart(situation.answer));
  const shownSteps = steps.slice(0, hints);
  const usable = Boolean(text.trim());
  const once = queue.length - given.size;
  const repeat = only || at >= once;

  const write = useCallback((value: string) => {
    setText(value);
    if (value) localStorage.setItem(draftKey(item.id), value);
    else localStorage.removeItem(draftKey(item.id));
  }, [item.id]);
  /** What was written on a card that is shown again. */
  const kept = useRef<string | null>(null);
  useEffect(() => { setText(kept.current ?? readDraft(item.id)); kept.current = null; }, [item.id]);

  const { learning } = data;
  const language = LEARNING_INFO[learning].name;
  const speech = useSpeech(learning, {
    onText: (said) => { spoken.current = item.id; write(said.slice(0, MAX_ANSWER)); setHeard(true); setPhase({ at: 'ask' }); },
    onNothing: () => setPhase({ at: 'silence' }),
    onTrouble: (t) => { setTrouble(t); setPhase({ at: 'ask' }); },
  });

  const isOver = phase.at === 'result' || phase.at === 'compare' || phase.at === 'answer';
  const result = phase.at === 'result' ? phase.result : null;
  const questions = useQuestions(item, { over: isOver, answer: phase.at === 'answer' ? '' : text, result }, first?.tries);

  // A card starts with the cursor in the answer field, and so does coming back to it.
  const writing = phase.at === 'ask' && !ended;
  useEffect(() => { if (writing) field.current?.focus(); }, [writing, at]);
  // For browsers without field-sizing.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || CSS.supports('field-sizing', 'content')) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, writing]);
  // The next photo is there before the next card.
  const upcoming = queue[at + 1];
  const nextMoment = upcoming && (upcoming.data.situations[upcoming.situation] ?? upcoming.data.situations[0]);
  const nextPhoto = nextMoment && pictureAt(upcoming.data, nextMoment)?.url;
  useEffect(() => {
    if (nextPhoto && (phase.at === 'result' || phase.at === 'compare' || phase.at === 'answer')) new Image().src = nextPhoto;
  }, [nextPhoto, phase.at]);
  useEffect(() => () => { checking.current?.abort(); hush(); }, []);

  const check = async () => {
    if (!text.trim()) return;
    const stop = new AbortController();
    checking.current = stop;
    setPhase({ at: 'checking' });
    setTrouble(null);
    setHeard(false);
    const slow = setTimeout(() => setPhase({ at: 'slow' }), SLOW);
    let late = false;
    const tooLate = setTimeout(() => { late = true; stop.abort(); }, GIVE_UP);
    try {
      const result = await api<CheckResult>('POST', 'check', { cardId: item.id, situation: item.situation, answer: text, aloud: spoken.current === item.id }, stop.signal);
      if (!stop.signal.aborted) setPhase({ at: 'result', result });
    } catch (error) {
      if (late || !stop.signal.aborted) setPhase({ at: 'failed', reason: late ? 'timeout' : error instanceof ApiError ? error.reason : undefined });
    } finally {
      clearTimeout(slow);
      clearTimeout(tooLate);
    }
  };
  const change = () => { checking.current?.abort(); setPhase({ at: 'ask' }); };
  const compare = () => { checking.current?.abort(); setPhase({ at: 'compare' }); };
  const listen = () => { if (trouble === 'unsupported') return; setTrouble(null); setHeard(false); setPhase({ at: 'listen' }); speech.start(); };
  const stopListening = () => { speech.cancel(); setPhase({ at: 'ask' }); };
  const hint = () => (hints < steps.length ? (setHints(hints + 1), field.current?.focus()) : !first && giveUp());
  const giveUp = () => { checking.current?.abort(); speech.cancel(); hush(); setTrouble(null); setPhase({ at: 'answer' }); };
  const toggleHint = (step: HintStep | undefined) => {
    if (!step) return;
    const next = new Set(covered);
    if (!next.delete(step)) next.add(step);
    setCovered(next);
    field.current?.focus();
  };
  const leave = () => router.push(only ? `/words/${item.id}` : '/');
  const end = () => {
    checking.current?.abort();
    speech.cancel();
    flush();
    if (!done.length) return leave();
    setPhase({ at: 'ask' });
    setEnded(true);
  };

  /** What is graded and kept. */
  const graded = first ?? { result, text, hints, aloud: spoken.current === item.id };
  const opened = steps.slice(0, graded.hints);
  const suggested = suggestRating(graded.result, opened);
  const canForget = opened.includes('letters') || !graded.result || graded.result.verdict === 'fix' || Boolean(graded.result.otherWord);
  /** The whole card from the start: the situation without the correction, the hints or what was said. */
  const again = () => {
    if (!result) return;
    hush();
    setFirst(first ? { ...first, tries: first.tries + 1 } : { result, text, hints, covered, aloud: spoken.current === item.id, tries: 1 });
    spoken.current = '';
    write('');
    setHints(0);
    setCovered(new Set());
    setHeard(false);
    setTrouble(null);
    setPhase({ at: 'ask' });
    window.scrollTo(0, 0);
  };
  /** Leaves the second try, back to what was said the first time. */
  const backToFirst = () => {
    if (!first) return;
    checking.current?.abort();
    speech.cancel();
    setText(first.text);
    setHints(first.hints);
    setCovered(first.covered);
    setTrouble(null);
    spoken.current = first.aloud ? item.id : '';
    setPhase({ at: 'result', result: first.result });
    setFirst(null);
  };

  const grade = async (rating: Rating) => {
    if (saving) return;
    if (repeat) return goOn();
    setSaving(true);
    try {
      await api('POST', 'review', { cardId: item.id, rating, answer: mend(graded.text, graded.result?.heard), result: graded.result, aloud: graded.aloud });
    } catch (error) {
      toast(messageOf(error));
      setSaving(false);
      return;
    }
    localStorage.removeItem(draftKey(item.id));
    const before = { first, phase, text, hints, covered, queue, skipped, given, at, done };
    takeBack.current = () => { takeBack.current = null; void undo(item.id, before); };
    toast(`${frameText(data.term)}: ${RATING_NAMES[rating]}`, { label: 'Undo', key: 'Ctrl Z', run: () => takeBack.current?.() });
    const [point] = graded.result?.points ?? [];
    setDone([...done, {
      id: item.id, term: data.term, learning, correct: graded.result?.verdict === 'correct' && !graded.result.otherWord, fix: point ? { from: point.from, to: point.to } : null,
      forgot: rating === 'again' ? { native: data.native, meaning: data.short.native, sentence: situation.answer } : null,
    }]);
    if (rating === 'again') {
      // Another moment of the same word, which now has to be remembered.
      setQueue([...queue, { ...item, situation: (item.situation + 1) % data.situations.length, hidden: true, fresh: false, kind: 'learn' }]);
      setGiven(new Set(given).add(item.id));
      setSkipped(new Map([...skipped].filter(([id]) => id !== item.id)));
      const next = queue[at + 1];
      await show(next ?? item, () => setAt(at + 1), next ? undefined : 0);
      return setSaving(false);
    }
    await goOn();
  };
  /** Back to the card as it was before its grade. */
  const undo = async (cardId: string, before: { first: First | null; phase: Phase; text: string; hints: number; covered: ReadonlySet<HintStep>; queue: QueueItem[]; skipped: ReadonlyMap<string, number>; given: ReadonlySet<string>; at: number; done: Done[] }) => {
    try {
      await api('DELETE', 'review', { cardId });
    } catch (error) {
      return toast(messageOf(error));
    }
    checking.current?.abort();
    speech.cancel();
    setQueue(before.queue);
    setSkipped(before.skipped);
    setGiven(before.given);
    setAt(before.at);
    setDone(before.done);
    setHints(before.hints);
    setCovered(before.covered);
    setPhase(before.phase);
    setFirst(before.first);
    setEnded(false);
    // After the text of the card, which is read when it is shown.
    kept.current = before.text;
    setText(before.text);
    window.scrollTo(0, 0);
  };
  const goOn = async () => {
    setSaving(true);
    localStorage.removeItem(draftKey(item.id));
    if (at + 1 === queue.length) {
      flush();
      if (only) leave();
      else setEnded(true);
    } else {
      await show(queue[at + 1], () => setAt(at + 1));
    }
    setSaving(false);
  };
  /** Moves to a card, with the hints it was left with. */
  const show = async (next: QueueItem | undefined, move: () => void, open = skipped.get(next?.id ?? '') ?? 0) => {
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!quiet) await page.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-out' }).finished;
    move();
    setText(readDraft(next?.id ?? ''));
    setPhase({ at: 'ask' });
    setFirst(null);
    setHints(open);
    setCovered(new Set());
    setHeard(false);
    window.scrollTo(0, 0);
    if (!quiet) page.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,0,0,1)' });
  };
  /** Nothing is saved, so the card stays due. It comes back after the others; the last one ends the session. */
  const skip = async () => {
    if (saving) return;
    if (at + 1 === queue.length || at + 1 === once) return end();
    checking.current?.abort();
    speech.cancel();
    setSaving(true);
    // A given-up card is at the end already.
    if (repeat) return goOn();
    setSkipped(new Map(skipped).set(item.id, hints));
    // Behind the others that still count, before the ones that come once more.
    await show(queue[at + 1], () => setQueue([...queue.slice(0, at), ...queue.slice(at + 1, once), item, ...queue.slice(once)]));
    setSaving(false);
  };

  const closeAsk = () => { setAsking(false); if (writing) field.current?.focus(); };
  const toggleAsk = () => (asking ? closeAsk() : setAsking(true));
  const canAsk = phase.at !== 'listen';

  const grading: Keys = { Digit0: canForget && (() => grade('again')), Digit1: () => grade('hard'), Digit2: () => grade('good'), Digit3: () => grade('easy'), Enter: () => grade(suggested), KeyA: result && again };
  const keys: Record<Phase['at'], Keys> = {
    ask: { 'Ctrl+KeyS': first ? backToFirst : skip, 'Ctrl+Slash': hint, 'Ctrl+Period': () => toggleHint(shownSteps.at(-1)), 'Ctrl+KeyM': listen, 'Ctrl+KeyG': !first && giveUp },
    listen: { Enter: () => (speech.transcript.sure || speech.transcript.rest) && speech.stop(), Escape: stopListening },
    silence: { Enter: listen, Escape: () => setPhase({ at: 'ask' }) },
    checking: { Escape: change },
    slow: { Escape: change, KeyC: compare },
    failed: { 'Ctrl+KeyS': first ? backToFirst : skip, Enter: check, KeyR: check, KeyC: compare },
    result: repeat ? { Enter: goOn, KeyA: again } : grading,
    compare: repeat ? { Enter: goOn } : grading,
    answer: { Enter: () => grade('again') },
  };
  const locked = phase.at === 'checking' || phase.at === 'slow' || phase.at === 'failed';
  // In a sentence that was begun, Ctrl Z belongs to the text.
  useKeys(ended ? {} : { Escape: asking ? closeAsk : end, 'Ctrl+KeyK': canAsk && toggleAsk, 'Ctrl+KeyZ': !(phase.at === 'ask' && text) && !locked && (() => takeBack.current?.()), ...keys[phase.at] });

  if (ended) {
    const last = queue.slice(0, done.length).findLast((q) => q.data.image && !broken.has(q.data.image.url));
    return (
      <Finish done={done} total={once} minutes={Math.max(1, Math.round((studiedSeconds() - started) / 60))} onContinue={() => setEnded(false)}
        photo={last?.data.image ? { image: last.data.image, alt: altOf(last.data.image, '') } : null} />
    );
  }

  const small = isOver ? !(result && result.verdict === 'correct') : phase.at === 'failed' || trouble !== null;
  const caption = <>{!isOver && <KindTag situation={situation} data={data} />}<Moment situation={situation} data={data} /></>;
  const asked = own(tongueOf(situation.ask.native, data));
  const long = situation.ask.native.length + situation.task.length > 140;
  const waiting = queue.slice(at).filter((q) => skipped.has(q.id)).length;
  /** What is still to come, with the card on the screen. One that was forgotten counts again until it was said once more. */
  const left = { new: 0, learn: 0, due: 0 };
  for (const q of queue.slice(at)) left[q.kind] += 1;
  const fieldShown = phase.at === 'ask' || locked;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing || locked) return;
    event.preventDefault();
    void check();
  };
  const problem = phase.at === 'failed' ? problemOf(phase.reason, provider) : null;

  return (
    <div className={asking ? 'rv nofoot asks' : 'rv nofoot'}>
      <header className="top">
        <Button type="button" variant="ghost" aria-label={only ? 'Back to the word' : 'End session'} onClick={end}><Icon name="x" /><span className="t">{only ? 'Back to the word' : 'End session'}</span>{!keys[phase.at].Escape && !asking && <Key>Esc</Key>}</Button>
        <div className="bar" role="progressbar" aria-label="Session progress" aria-valuenow={at} aria-valuemin={0} aria-valuemax={queue.length}><i style={{ width: `${(at / queue.length) * 100}%` }} /></div>
        <div className="asked">
          <span className="sm muted num">{only ? 'Practice' : waiting > 0 && `${waiting} skipped`}</span>
          {!only && <Counts of={left} now={item.kind} />}
          <Button type="button" variant="ghost" aria-label="Ask about this card" aria-expanded={asking} disabled={!canAsk} onClick={toggleAsk}><Icon name="speaking" /><span className="t">Ask</span><Key>Ctrl K</Key></Button>
        </div>
      </header>
      <main ref={page}>
        {image && !broken.has(image.url) ? (
          <Scene image={image} alt={altOf(image, data.term)} small={small} onBroken={() => setBroken(new Set([...broken, image.url]))}>
            <div className="cap own" {...asked} style={long ? { fontSize: 'var(--text-lg)' } : undefined}>{caption}</div>
          </Scene>
        ) : (
          <div className={small ? 'alone own small' : 'alone own'} {...asked} style={long ? { fontSize: 'var(--text-xl)' } : undefined}><p>{caption}</p></div>
        )}
        <div className="col">
          {!isOver && first && <p className="fresh">From the start. The grade is for your first try.</p>}
          {!isOver && repeat && !first && <p className="fresh">{only ? 'Just practice. Its next review stays as it is.' : 'Once more'}</p>}
          {!isOver && <AskLine data={data} kind={kindOf(situation, data)} fresh={item.fresh && !first} hidden={hidden} letters={!shownSteps.includes('letters') ? null : covered.has('letters') ? 'covered' : 'shown'} last={shownSteps.at(-1) === 'letters'} onToggle={() => toggleHint('letters')} />}
          <label className="sr" htmlFor="answer" hidden={!fieldShown}>Your sentence</label>
          <textarea id="answer" ref={field} className="write" hidden={!fieldShown} rows={1} lang={learning} dir="ltr" spellCheck={false} autoComplete="off" maxLength={MAX_ANSWER}
            placeholder={`Type your sentence in ${language}`} readOnly={locked} value={text} onKeyDown={onKeyDown}
            onChange={(event) => { write(event.target.value); setHeard(false); }}
            style={{ ...(locked ? { borderColor: 'var(--line)' } : {}), ...(text.length > 90 ? { fontSize: 'var(--text-xl)' } : {}) }} />

          {phase.at === 'ask' && (
            <>
              {heard && <p className="live">Fix any word that was heard wrong, then check.</p>}
              {trouble && <Trouble {...SPEECH[trouble]} />}
              <div className="acts">
                {first ? <Button type="button" variant="ghost" size="lg" onClick={backToFirst}>Back to the correction<Key>Ctrl S</Key></Button>
                  : <Button type="button" variant={hints < steps.length ? 'ghost' : 'secondary'} size="lg" onClick={giveUp}>Give up<Key>Ctrl G</Key></Button>}
                {hints < steps.length && <Button type="button" variant="secondary" size="lg" onClick={hint}><Icon name="hint" />{hints === 0 ? 'Hint' : 'Next hint'}<Key>Ctrl /</Key></Button>}
                {!only && !first && <Button type="button" variant="secondary" size="lg" onClick={skip}><Icon name="skip" />Skip<Key>Ctrl S</Key></Button>}
                {text || trouble === 'unsupported' ? <Button type="button" size="lg" disabled={!usable} onClick={check}>Check<Key>Enter</Key></Button>
                  : <Button type="button" size="lg" onClick={listen}><Icon name="mic" />Speak<Key>Ctrl M</Key></Button>}
              </div>
              {hints > 0 && <Hints steps={shownSteps} covered={covered} onToggle={toggleHint} data={data} situation={situation} />}
            </>
          )}
          {phase.at === 'listen' && (
            <>
              <Listening transcript={speech.transcript} learning={learning} />
              <div className="acts">
                <Button type="button" variant="secondary" size="lg" onClick={stopListening}>Cancel<Key>Esc</Key></Button>
                <Button type="button" size="lg" disabled={!speech.transcript.sure && !speech.transcript.rest} onClick={speech.stop}>Stop<Key>Enter</Key></Button>
              </div>
            </>
          )}
          {phase.at === 'silence' && (
            <>
              <p className="write muted">Nothing was heard</p>
              <p className="live" role="status">Move closer to the microphone and try again, or type your sentence.</p>
              <div className="acts">
                <Button type="button" variant="secondary" size="lg" onClick={() => setPhase({ at: 'ask' })}>Type instead<Key>Esc</Key></Button>
                <Button type="button" size="lg" autoFocus onClick={listen}><Icon name="mic" />Try again<Key>Enter</Key></Button>
              </div>
            </>
          )}
          {(phase.at === 'checking' || phase.at === 'slow') && (
            <>
              <div className="line" aria-hidden="true"><i /></div>
              <p className="live" role="status">{phase.at === 'slow' ? 'Still checking. This is taking longer than usual.' : 'Checking your sentence'}</p>
              <div className="acts">
                <Button type="button" variant="ghost" size="lg" onClick={change}>Change my answer<Key>Esc</Key></Button>
                {phase.at === 'slow' && <Button type="button" variant="secondary" size="lg" onClick={compare}>Compare myself<Key>C</Key></Button>}
              </div>
            </>
          )}
          {phase.at === 'failed' && problem && (
            <>
              <Trouble title="Your sentence wasn’t checked." fix={`${phase.reason === 'timeout' ? problem.title.replace('in time', 'within 30 seconds') : `${problem.title} ${problem.fix}`} Your sentence is safe.`} />
              <div className="acts">
                <Button type="button" variant="ghost" size="lg" onClick={first ? backToFirst : skip}>{first ? 'Back to the correction' : 'Skip'}<Key>Ctrl S</Key></Button>
                <Button type="button" variant="secondary" size="lg" onClick={compare}>Compare myself<Key>C</Key></Button>
                <Button type="button" size="lg" autoFocus onClick={check}><Icon name="retry" />Try again<Key>Enter</Key></Button>
              </div>
            </>
          )}
          {result && <Result result={result} data={data} sample={situation.answer} />}
          {result && <MisheardWords words={result.heard} learning={learning} />}
          {result && <div className="once"><Button type="button" variant="secondary" onClick={again}><Icon name="retry" />Answer again<Key>A</Key></Button></div>}
          {phase.at === 'compare' && (
            <>
              <h1 className="verdict" style={{ color: 'var(--ink)' }}>Compare the two sentences</h1>
              <p className="sm muted">Different wording can be right too.</p>
              <div className="cmp">
                <div><h2>You said</h2><p lang={learning} dir="ltr">{text}</p></div>
                <div><h2>One good answer</h2><p><Sentence text={situation.answer} learning={learning} /></p></div>
              </div>
            </>
          )}
          {(result || phase.at === 'compare') && repeat && <div className="acts"><Button type="button" size="lg" autoFocus onClick={goOn}>{at + 1 === queue.length ? 'Finish' : 'Next card'}<Key>Enter</Key></Button></div>}
          {(result || phase.at === 'compare') && !repeat && <Grades key={`grade-${at}`} canForget={canForget} second={Boolean(first)} saw={opened.includes('letters')} next={item.next} suggested={suggested} onGrade={grade} busy={saving} />}
          {phase.at === 'answer' && (
            <>
              <GivenUp data={data} answer={situation.answer} />
              <p className="sm muted mt-6">{only ? 'Read it aloud once.' : repeat ? `Read it aloud once. It comes back ${comesBack(item.next.again)}.` : `Read it aloud once. You’ll get it again at the end of this session, and ${comesBack(item.next.again)}.`}</p>
              <div className="acts"><Button type="button" size="lg" autoFocus onClick={() => grade('again')}>{repeat && at + 1 === queue.length ? 'Finish' : 'Next card'}<Key>Enter</Key></Button></div>
            </>
          )}
        </div>
      </main>
      {asking && <Ask questions={questions} card={data} over={isOver} hidden={hidden} fixed={result?.verdict === 'fix'} provider={provider} onClose={closeAsk} />}
    </div>
  );
}
