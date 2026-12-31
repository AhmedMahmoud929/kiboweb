'use client';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { RATING_NAMES, type CardData, type CheckPoint, type CheckResult, type NativeWay, type Next, type PromptKind, type Rating, type Situation } from '@/lib/contract';
import { plain } from '@/lib/core/answers';
import { frameText, isFrame } from '@/lib/core/frame';
import { firstLetters, letterCount, sentenceStart, type HintStep } from '@/lib/core/hints';
import { letters } from '@/lib/core/term';
import { dayLabel } from '@/lib/client/format';
import { Icon } from '../icon';
import { HelpWords, Sentence } from '../sentence';
import { Frame } from '../frame';
import { Change, Repair } from '../repair';
import { TypeBadge } from '../words/fact-badge';
import { fullMeaning, Hear, homeMeaning, Key, Mixed, Own } from '../common';

/** The first letters, once they were asked for: shown, or covered again. `last` when they are the newest hint. */
interface Letters { letters: 'shown' | 'covered' | null; last: boolean; onToggle: () => void }

/** "Say it with postpone", "Write it with" and so on, or its dots while the word has to be remembered. */
export function AskLine({ fresh, ...props }: { data: CardData; kind: PromptKind; fresh: boolean; hidden: boolean } & Letters) {
  return <>{fresh && <p className="fresh">{props.kind === 'moment' ? 'New situation' : 'New question'}</p>}<Asked {...props} /></>;
}

const VERBS: Record<PromptKind, string> = { moment: 'Say it with', tell: 'Tell it with', write: 'Write it with', translate: 'Translate it with' };

function Asked({ data, kind, hidden, letters: state, last, onToggle }: { data: CardData; kind: PromptKind; hidden: boolean } & Letters) {
  const open = state === 'shown';
  const verb = VERBS[kind];
  if (!hidden) return <div className="ask"><span>{verb}</span><Term data={data} /></div>;
  if (isFrame(data.term) && !state) return <div className="ask"><span>{verb} a structure you learned</span></div>;
  const n = letterCount(data.term);
  const cells = firstLetters(data.term);
  const start = cells.filter((c) => c.kind === 'shown').map((c) => c.char.toLocaleUpperCase(data.learning)).join(', ');
  return (
    <div className="ask" aria-live="polite">
      <span>{verb}</span>
      <strong className="mark blank" role="img" aria-label={open ? `Hidden word, starts with ${start}` : `Hidden word, ${n} letters`}>
        {cells.map((c) => (c.kind === 'gap' || (open && c.kind === 'shown') ? c.char : '·')).join('')}
      </strong>
      {!isFrame(data.term) && <span className="tags"><TypeBadge pos={data.pos} />{!state && `${n} letters`}</span>}
      {state && <Button type="button" variant="ghost" aria-label={open ? 'Hide the first letters' : 'Show the first letters'} onClick={onToggle}><Icon name={open ? 'hide' : 'show'} /><span className="t">{open ? 'Hide' : 'Show'}</span>{last && <Key>Ctrl .</Key>}</Button>}
    </div>
  );
}

/** The studied word or structure, highlighted, and its sound. */
export const Term = ({ data }: { data: Pick<CardData, 'term' | 'learning'> }) => (
  <><strong className="mark" lang={data.learning}><Frame term={data.term} /></strong><Hear learning={data.learning} text={frameText(data.term)} label={`Hear ${frameText(data.term)}`} /></>
);

const TITLES = { meaning: 'What it means', words: 'Helper words', start: 'Start of the sentence' };

/** Newest first; the first letters are shown in the word itself. Older ones stay. One that was read can be hidden, to answer from memory, and shown again. */
export function Hints({ steps, covered, onToggle, data, situation }: { steps: HintStep[]; covered: ReadonlySet<HintStep>; onToggle: (step: HintStep) => void; data: CardData; situation: Situation }) {
  type Row = keyof typeof TITLES;
  const rows = steps.filter((s): s is Row => s !== 'letters').toReversed();
  if (!rows.length) return null;
  const title = (step: Row) => (step === 'start' && isFrame(data.term) ? 'What goes in the gaps' : TITLES[step]);
  const show = (step: Row) => {
    if (step === 'meaning') return <Own native={data.native} known={data.home?.short} className="text-xl">{data.short.native}</Own>;
    if (step === 'words') return <HelpWords situation={situation} data={data} />;
    return <p className="text-xl font-light" lang={data.learning}>{sentenceStart(situation.answer)}</p>;
  };
  return (
    <ol className="hints" reversed aria-label="Hints, newest first" aria-live="polite">
      {rows.map((step) => {
        const off = covered.has(step);
        return (
          <li key={step} className={off ? 'off' : undefined}>
            <h2>{title(step)}</h2>
            <div>{off ? <span className="sr">Hidden</span> : show(step)}</div>
            <Button type="button" variant="ghost" aria-label={`${off ? 'Show' : 'Hide'} ${title(step).toLowerCase()}`} onClick={() => onToggle(step)}><Icon name={off ? 'show' : 'hide'} />{off ? 'Show' : 'Hide'}{step === steps.at(-1) && <Key>Ctrl .</Key>}</Button>
          </li>
        );
      })}
    </ol>
  );
}

/** The reasons in the order of the sentence, as it is read. One that can't be found in it comes last. */
function inOrder(points: CheckPoint[], said: CheckResult['said']) {
  const own = letters(said.filter((p) => p.k !== 'added').map((p) => p.t).join(' '));
  const place = ({ from }: CheckPoint) => { const at = own.indexOf(letters(from)); return at < 0 ? own.length : at; };
  return points.toSorted((a, b) => place(a) - place(b));
}

/** `sample` is another good way to say it, shown when it is not what was said. */
export function Result({ result, data, sample }: { result: CheckResult; data: Pick<CardData, 'term' | 'learning' | 'native'>; sample?: string }) {
  const { verdict, said, better, points, otherWord, native } = result;
  const best = native && <NativeLine native={native} same={letters(plain(native.say)) === letters(plain(better))} data={data} />;
  if (verdict === 'correct')
    return (
      <>
        <h1 className="verdict" role="status">{otherWord ? (isFrame(data.term) ? 'Good sentence. Now use the structure.' : `Good sentence. Now say it with ${data.term}.`) : <><Icon name="check" />Correct</>}</h1>
        <p className="said" style={better.length > 90 || otherWord ? undefined : { fontSize: 'var(--text-2xl)' }}><Sentence text={better} learning={data.learning} /><Hear text={plain(better)} learning={data.learning} /></p>
        {otherWord && (
          <>
            <p className="ask mt-4"><span>{isFrame(data.term) ? 'The structure is' : 'This card’s word is'}</span><Term data={data} /></p>
            <Own native={data.native} className="text-center"><Mixed text={otherWord} card={data} /></Own>
          </>
        )}
        {!otherWord && best}
        {!otherWord && !best && sample && letters(plain(sample)) !== letters(plain(better)) && <div className="better also"><h2>You could also say</h2><p><Sentence text={sample} learning={data.learning} /><Hear text={plain(sample)} learning={data.learning} /></p></div>}
      </>
    );
  // Nothing of it stayed: that is another sentence and not a fix.
  if (!said.some((p) => p.k === 'plain'))
    return (
      <>
        <h1 className="verdict" role="status">Say it like this</h1>
        <p className="said"><Sentence text={better} learning={data.learning} /><Hear text={better} learning={data.learning} /></p>
        {points.map((p) => <Own key={p.from} native={data.native} className="mt-4 text-center"><Mixed text={p.why} card={data} /></Own>)}
        {best}
        <div className="better"><h2>You said</h2><p className="muted" lang={data.learning} dir="ltr">{said.filter((p) => p.k === 'cut').map((p) => p.t).join(' ')}</p></div>
      </>
    );
  return (
    <>
      <h1 className="verdict" role="status">{['One small fix', 'Two small fixes', 'Three small fixes'][points.length - 1] ?? 'A small fix'}</h1>
      <p className="said" lang={data.learning} dir="ltr">
        <Repair parts={said} /><Hear text={better} learning={data.learning} />
      </p>
      {points.length > 0 && (
        <ul className={points.length === 1 ? 'fixes one' : 'fixes'} aria-label="Why">
          {inOrder(points, said).map((p) => (
            <li key={p.from}>
              <p lang={data.learning} dir="ltr"><Change from={p.from} to={p.to} /></p>
              <Own native={data.native}><Mixed text={p.why} card={data} /></Own>
            </li>
          ))}
        </ul>
      )}
      {best || <div className="better"><h2>Your sentence, fixed</h2><p><Sentence text={better} learning={data.learning} /><Hear text={better} learning={data.learning} /></p></div>}
    </>
  );
}

/** Not their sentence repaired, which stands above it, but the message as people really say it. */
function NativeLine({ native: { say, note }, same, data }: { native: NativeWay; same: boolean; data: Pick<CardData, 'learning' | 'native'> }) {
  return (
    <div className="better best">
      <h2>{same ? 'A native speaker would say it like you' : 'A native speaker would say'}</h2>
      {!same && <p><Sentence text={say} learning={data.learning} /><Hear text={plain(say)} learning={data.learning} /></p>}
      <Own native={data.native} className="sm muted text-center"><Mixed text={note} card={data} /></Own>
    </div>
  );
}

/** Everything about a word that was not remembered: what it is, what it means, and how it would be said here. */
export function GivenUp({ data, answer }: { data: CardData; answer: string }) {
  return (
    <>
      <h1 className="gave" role="status"><Term data={data} /></h1>
      <p className="sm muted mt-1">{[data.ipa, isFrame(data.term) ? '' : data.pos].filter(Boolean).join('  ')}</p>
      <Own native={data.native} known={homeMeaning(data)} className="mt-3 text-center text-xl">{fullMeaning(data)}</Own>
      <div className="better"><h2>Here you could say</h2><p><Sentence text={answer} learning={data.learning} /><Hear text={plain(answer)} learning={data.learning} /></p></div>
    </>
  );
}

const GRADES = ['hard', 'good', 'easy'] as const;

/** `saw`: the first letters were shown, so it was not remembered. */
export function Grades({ next, suggested, onGrade, busy, canForget, saw, second }: { canForget: boolean; saw: boolean; /** The card was answered again, and the grade is for the first time. */ second: boolean; next: Next; suggested: Rating; onGrade: (rating: Rating) => void; busy: boolean }) {
  const first = useRef<HTMLButtonElement>(null);
  // Not out of a question that is being typed beside the card.
  useEffect(() => { if (!document.activeElement?.closest('.asker')) first.current?.focus(); }, []);
  const four = canForget || saw;
  const back = dayLabel(next.again);
  const title = saw ? `You saw the first letters, so it comes back ${back === 'Tomorrow' ? 'tomorrow' : `on ${back}`}.` : second ? 'How hard was it the first time?' : 'How hard was it to say?';
  // 0 is always Forgot, and 1, 2 and 3 stay the same buttons on every card.
  const keyOf = (rating: Rating, i: number) => (rating === suggested ? `${i + 1} or Enter` : `${i + 1}`);
  const button = (rating: Rating, i: number) => (
    <Button key={rating} type="button" ref={rating === suggested ? first : null} variant={rating === suggested ? 'default' : 'secondary'} aria-disabled={busy} onClick={() => onGrade(rating)}>
      <span>{RATING_NAMES[rating]}<Key>{keyOf(rating, i)}</Key></span>
      <span className="d">{dayLabel(next[rating])}</span>
    </Button>
  );
  return (
    <div className={four ? 'grade four' : 'grade'} role="group" aria-label={title}>
      <h2>{title}</h2>
      <div>
        {four && button('again', -1)}
        {GRADES.map(button)}
      </div>
    </div>
  );
}
