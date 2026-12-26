'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { TalkFix, TalkRound, TalkRow } from '@/lib/contract';
import { diffWords } from '@/lib/core/diff';
import { isRepaired, perMinute, usedIn, wordCount } from '@/lib/core/talk';
import { timeOf, TELL_ROUNDS } from '@/lib/core/talk-sizes';
import { frameText } from '@/lib/core/frame';
import { Hear, Key, Mixed, own, Own } from '../common';
import { Icon } from '../icon';
import { SayAgain } from '../review/say-again';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { bySentence, isUsed, lessonsOf, mineOf, Top } from './parts';
import { clockOf, KIND } from './words';

/** The learner's sentence with its repair laid over it. */
export const Repaired = ({ said, better }: Pick<TalkFix, 'said' | 'better'>) => (
  <>{diffWords(said, better).map((p, i) => <span key={i}>{i > 0 && ' '}{p.k === 'cut' ? <del>{p.t}</del> : p.k === 'added' ? <ins className="mark in">{p.t}</ins> : p.t}</span>)}</>
);

/** After a round: what worked, what to repair, and the same again. */
export function Feedback({ talk, round, onAgain, onDone, onDropped }: { talk: TalkRow; round: TalkRound; onAgain: () => void; onDone: () => void; onDropped: (ids: string[]) => void }) {
  const { learning, native, kind, scene } = talk;
  const { toast } = useShell();
  const { review } = round;
  const text = mineOf(round.turns);
  const before = lessonsOf(talk, round);
  const words = scene.words.filter((w) => usedIn(text, w.term, learning));
  const [saying, setSaying] = useState<string | null>(null);
  /** The place of this round among the times a talk is meant to be given. */
  const turn = ((round.number - 1) % TELL_ROUNDS) + 1;
  // The second time is where it gets fluent, so it is offered first until it was done.
  const again = kind === 'tell' ? turn < TELL_ROUNDS : kind === 'write' ? round.number === 1 && Boolean(review?.fixes.length) : round.number === 1;
  const [open, setOpen] = useState(false);
  /** Has the focus, while the page stays at its top. */
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => { main.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  const model = review?.model ?? talk.rounds.findLast((r) => r.review?.model)?.review?.model ?? null;
  useKeys(saying ? {} : { Escape: onDone, Enter: again ? onAgain : onDone });
  const drop = async (fixes: TalkFix[]) => {
    try {
      for (const { id } of fixes) await api('DELETE', 'talk/slips', { id });
      onDropped(fixes.map((f) => f.id));
    } catch (e) {
      toast(messageOf(e));
    }
  };
  const sameTalk = talk.rounds.filter((r) => r.doneAt !== null && Math.ceil(r.number / TELL_ROUNDS) === Math.ceil(round.number / TELL_ROUNDS) && r.number <= round.number);
  const used = before.filter((f) => isUsed(text, f));
  const againText = kind === 'tell' ? `Again, in ${clockOf(timeOf(talk.level, turn + 1))}` : KIND[kind].again;
  const title = !review ? (kind === 'write' ? 'Your better version is saved' : 'Said once more')
    : review.fixes.length ? `${count(review.fixes.length, 'thing')} to repair` : 'Nothing to repair';
  return (
    <div className="rv nofoot tk after">
      <Top label="Done" onEnd={onDone} esc={!saying} middle={<span className="sm muted" lang={learning}>{scene.title}</span>} right={round.number > 1 ? `Time ${round.number}` : ''} />
      <main>
        <h1>{title}</h1>
        {review && <Own native={native} className="praise"><Mixed text={review.praise} card={talk} /></Own>}
        <dl className="stats">
          {scene.goals.length > 0 && (kind === 'chat' || review) && <div><dt>{kind === 'chat' ? 'done' : 'points'}</dt><dd className="num">{round.reached.length} of {scene.goals.length}</dd></div>}
          <div><dt>{kind === 'write' ? 'words' : 'words said'}</dt><dd className="num">{wordCount(text)}</dd></div>
          {kind === 'tell' && round.seconds > 0 && <div><dt>words a minute</dt><dd className="num">{perMinute(text, round.seconds)}</dd></div>}
          {before.length > 0 && <div><dt>repaired since last time</dt><dd className="num">{used.length} of {before.length}</dd></div>}
          {scene.words.length > 0 && <div><dt>your words used</dt><dd className="num">{words.length} of {scene.words.length}</dd></div>}
        </dl>
        {kind === 'tell' && sameTalk.length > 1 && (
          <section className="speed" aria-label="Your speed each time">
            {sameTalk.map((r) => { const n = perMinute(mineOf(r.turns), r.seconds); return <p key={r.id}><span className="sm muted num">Time {((r.number - 1) % TELL_ROUNDS) + 1}</span><span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (n / Math.max(1, ...sameTalk.map((s) => perMinute(mineOf(s.turns), s.seconds)))) * 100)}%` }} /></span><b className="num">{n}</b></p>; })}
          </section>
        )}
        {review && review.fixes.length > 0 && (
          <ol className="mend">
            {bySentence(review.fixes).map((fixes) => { const [f] = fixes; return (
              <li key={f.id}>
                <p className="its" lang={learning} dir="ltr"><Repaired {...f} /></p>
                {fixes.map((one) => <Own key={one.id} native={native}><Mixed text={one.why} card={talk} /></Own>)}
                <div className="repair">
                  {kind !== 'write' && (!saying || saying === f.id) && <SayAgain quiet learning={learning} isRight={(s) => fixes.every((one) => isRepaired(s, one))} onListening={(on) => setSaying(on ? f.id : null)} />}
                  {saying !== f.id && <Hear text={f.better} learning={learning} label="Hear it right" />}
                  {saying !== f.id && <Button type="button" variant="ghost" onClick={() => void drop(fixes)}>{kind === 'write' ? 'Leave it out' : 'I didn’t say that'}</Button>}
                </div>
              </li>
            ); })}
          </ol>
        )}
        {review && review.nicer.length > 0 && (
          <section className="nicer">
            <h2>People would say</h2>
            <ul className="rows">{review.nicer.map((n) => <li key={n.said}><p className="muted" lang={learning} dir="ltr">{n.said}</p><p><Sentence text={n.better} learning={learning} /><Hear text={n.better} learning={learning} /></p>{n.why && <p className="sm muted own" {...own(native)}><Mixed text={n.why} card={talk} /></p>}</li>)}</ul>
          </section>
        )}
        {scene.words.length > 0 && words.length < scene.words.length && again && <p className="sm muted unused">Not used yet: {scene.words.filter((w) => !words.includes(w)).map((w, i) => <span key={w.term} lang={learning}>{i > 0 && ', '}{frameText(w.term)}</span>)}</p>}
        {/* It would only be copied before the second try. */}
        {model && !again && (
          <section className="nicer">
            <h2>{kind === 'write' ? 'How a native speaker might write yours' : 'How a native speaker might say yours'}</h2>
            <div className="model">{model.split(/\n+/).filter(Boolean).map((p, i) => <p key={i}><Sentence text={p} learning={learning} /></p>)}<Hear text={model} learning={learning} label="Hear all of it" /></div>
          </section>
        )}
        <div className="acts">
          <Button type="button" variant="secondary" size="lg" onClick={again ? onDone : onAgain}>{again ? 'Done' : kind === 'tell' ? 'Once more from the start' : KIND[kind].again}{again && <Key>Esc</Key>}</Button>
          <Button ref={main} type="button" size="lg" onClick={again ? onAgain : onDone}>{again ? againText : 'Done'}<Key>Enter</Key></Button>
        </div>
        {again && kind !== 'write' && <p className="sm muted mt-3">Saying it again is what makes you fluent.</p>}
        {kind === 'chat' ? (
          <section className="whole">
            <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="reading" />{open ? 'Hide the conversation' : 'Read the conversation'}</Button>
            {open && <ol className="bubbles">{round.turns.map((t, i) => <li key={i} className={t.by}>{t.by === 'them' && <span className="who">{scene.partner?.name}</span>}<p>{t.by === 'them' ? <Sentence text={t.text} learning={learning} /> : <span lang={learning}>{t.text}</span>}</p></li>)}</ol>}
          </section>
        ) : (
          <section className="whole">
            <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="reading" />{open ? 'Hide' : kind === 'tell' ? 'Read what I said' : 'Read what I wrote'}</Button>
            {open && <p className="mine-text" lang={learning} dir="ltr">{text}</p>}
          </section>
        )}
      </main>
    </div>
  );
}
