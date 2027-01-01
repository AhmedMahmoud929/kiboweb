'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { TalkFix, TalkIdeal, TalkRound, TalkRow, TalkScore } from '@/lib/contract';
import { diffWords } from '@/lib/core/diff';
import { isMended, isRepaired, perMinute, usedIn, wordCount } from '@/lib/core/talk';
import { timeOf, TELL_ROUNDS } from '@/lib/core/talk-sizes';
import { frameText } from '@/lib/core/frame';
import { lower } from '@/lib/core/lower';
import type { Learning } from '@/lib/languages';
import { Hear, Key, Mixed, Own, Segmented } from '../common';
import { Icon } from '../icon';
import { SayAgain } from '../review/say-again';
import { Repair } from '../repair';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { Ideal } from './ideal';
import { Report } from './report';
import { Score } from './score';
import { SaidBefore } from '../said-before';
import { bySentence, Face, Goals, lessonsOf, mineOf, Missing, Top } from './parts';
import { clockOf, KIND } from './words';

/** The learner's sentence with its repair laid over it. */
export const Repaired = ({ said, better, learning }: Pick<TalkFix, 'said' | 'better'> & { /** Its words can then be tapped. */ learning?: Learning }) => (
  <Repair parts={diffWords(said, better)} {...(learning && { within: better, learning })} />
);

/** After a press by mistake, or one that came late, nothing starts by itself. */
const CALM_MS = 800;
/** Time to take back that something was not said. */
const UNDO_MS = 6000;

/** After a round: what worked, what to repair, and the same again. */
export function Feedback({ talk, round, onAgain, onDone, onCheck, onDropped, onIdeal, onScore }: { talk: TalkRow; round: TalkRound; onAgain: () => void; onDone: () => void; /** Reads a version that was only saved. */ onCheck: () => void; onDropped: (ids: string[]) => void; onIdeal: (ideal: TalkIdeal) => void; onScore: (score: TalkScore) => void }) {
  const { learning, native, kind, scene } = talk;
  const { toast } = useShell();
  const { review } = round;
  const text = mineOf(round.turns);
  const before = lessonsOf(talk, round);
  const mended = before.filter((f) => isMended(text, f));
  const used = scene.words.filter((w) => usedIn(text, w.term, learning));
  const goals = scene.goals.length;
  const got = round.reached.length;
  /** The place of this round among the times a talk is meant to be given. */
  const turn = ((round.number - 1) % TELL_ROUNDS) + 1;
  // The second time is where it gets fluent, so it is offered first until it was done.
  const again = kind === 'tell' ? turn < TELL_ROUNDS : kind === 'write' ? round.number === 1 && Boolean(review?.fixes.length) : round.number === 1;
  const [open, setOpen] = useState(false);
  /** A conversation has three things to look at. The ideal one is written while the repairs are read. */
  const [part, setPart] = useState<'mend' | 'ideal' | 'said'>('mend');
  const wants = kind === 'chat' && Boolean(review);
  const [noIdeal, setNoIdeal] = useState(false);
  const told = useRef(onIdeal);
  useEffect(() => void (told.current = onIdeal));
  const waits = wants && !review?.ideal;
  useEffect(() => {
    if (!waits || noIdeal) return;
    let here = true;
    api<TalkIdeal>('POST', `talk/${talk.id}/ideal`, { round: round.id }).then((ideal) => { if (here) told.current(ideal); }, () => { if (here) setNoIdeal(true); });
    return () => { here = false; };
  }, [waits, noIdeal, talk.id, round.id]);
  // One from before there were scores gets its own as it is opened.
  const [noScore, setNoScore] = useState(false);
  const scored = useRef(onScore);
  useEffect(() => void (scored.current = onScore));
  const unmarked = Boolean(review) && !review?.score;
  useEffect(() => {
    if (!unmarked || noScore) return;
    let here = true;
    api<TalkScore>('POST', `talk/${talk.id}/score`, { round: round.id }).then((score) => { if (here) scored.current(score); }, () => { if (here) setNoScore(true); });
    return () => { here = false; };
  }, [unmarked, noScore, talk.id, round.id]);
  const scoreBefore = talk.rounds.findLast((r) => r.number < round.number && r.review?.score)?.review?.score?.total ?? null;
  const model = review?.model ?? talk.rounds.findLast((r) => r.review?.model)?.review?.model ?? null;

  const [saying, setSaying] = useState<string | null>(null);
  const [said, setSaid] = useState<ReadonlySet<string>>(new Set());
  const calm = useRef(0);
  useEffect(() => { calm.current = Date.now(); window.scrollTo(0, 0); }, []);
  const listening = (id: string | null) => { calm.current = Date.now(); setSaying(id); };
  const next = () => { if (Date.now() - calm.current > CALM_MS) (again ? onAgain : onDone)(); };
  useKeys(saying ? {} : { Escape: onDone, Enter: next });

  /** Taken out, and not gone yet. */
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const leaving = useRef(new Map<string, { go: () => void; timer: ReturnType<typeof setTimeout> }>());
  const drop = (fixes: [TalkFix, ...TalkFix[]]) => {
    const key = fixes[0].id;
    setOut((o) => new Set([...o, key]));
    const go = () => {
      leaving.current.delete(key);
      Promise.all(fixes.map(({ id }) => api('DELETE', 'talk/slips', { id }))).then(() => onDropped(fixes.map((f) => f.id)), (e: unknown) => { back(key); toast(messageOf(e)); });
    };
    leaving.current.set(key, { go, timer: setTimeout(go, UNDO_MS) });
  };
  const back = (key: string) => setOut((o) => new Set([...o].filter((k) => k !== key)));
  const undo = (key: string) => { clearTimeout(leaving.current.get(key)?.timer); leaving.current.delete(key); back(key); };
  // Whoever leaves the page meant it.
  useEffect(() => { const waiting = leaving.current; return () => { for (const { go, timer } of waiting.values()) { clearTimeout(timer); go(); } }; }, []);

  const sameTalk = talk.rounds.filter((r) => r.doneAt !== null && Math.ceil(r.number / TELL_ROUNDS) === Math.ceil(round.number / TELL_ROUNDS) && r.number <= round.number);
  const speeds = sameTalk.map((r) => perMinute(mineOf(r.turns), r.seconds));
  const [first = 0] = speeds;
  const now = speeds.at(-1) ?? 0;
  const cards = review ? bySentence(review.fixes) : [];
  const left = cards.filter(([f]) => !out.has(f.id));
  const title = before.length > 0 && mended.length === before.length ? (review && got < goals ? `Repaired, ${count(goals - got, 'point')} still missing` : 'All repaired')
    : kind === 'tell' && turn > 1 && first > 0 && now > first ? `Faster: ${first} to ${now} words a minute`
    : kind === 'tell' && turn === 2 ? 'Two done, one to go'
    : kind === 'tell' && turn === 3 ? 'Three times done'
    : kind === 'write' && !review ? 'Your better version is saved'
    : goals > 0 && got < goals ? (kind === 'chat' ? `${got} of ${goals} done` : `${got} of ${goals} points covered`)
    : kind === 'chat' ? (goals > 0 ? 'You got everything done' : 'The conversation is over') : kind === 'tell' ? 'You said it all' : cards.length ? 'A good first version' : 'Your text is clear';
  const stats: [string, string | number][] = [
    ...(kind === 'chat' ? [] : [[kind === 'write' ? 'words' : 'words said', wordCount(text)] as [string, number]]),
    ...(kind === 'tell' && now > 0 && sameTalk.length < 2 ? [['words a minute', now] as [string, number]] : []),
    ...(used.length ? [['your words used', `${used.length} of ${scene.words.length}`] as [string, string]] : []),
  ];
  const mine = kind === 'write' && !again;
  return (
    <div className="rv nofoot tk after">
      <Top label="Done" onEnd={onDone} esc={!saying} middle={<span className="sm muted" lang={learning}>{scene.title}</span>} right={<>{round.number > 1 && <span className="time">Time {round.number}</span>}<Report talk={talk} waits={waits && !noIdeal} /></>} />
      <main>
        <h1>{title}</h1>
        {goals > 0 && (kind === 'chat' || review) && <Goals talk={talk} reached={round.reached} />}
        {review && <Score talk={talk} score={review.score} before={scoreBefore} failed={noScore} onAgain={() => setNoScore(false)} />}
        {kind === 'tell' && !review && <Missing talk={talk} before={round.number} label="Missing last time" />}
        {stats.length > 0 && <dl className="stats">{stats.map(([name, value]) => <div key={name}><dt>{name}</dt><dd className="num">{value}</dd></div>)}</dl>}
        {kind === 'tell' && sameTalk.length > 1 && now > 0 && (
          <section className="speed" aria-label="Words a minute, each time">
            <h2>Words a minute</h2>
            {sameTalk.map((r, i) => <p key={r.id}><span className="sm muted num">Time {((r.number - 1) % TELL_ROUNDS) + 1}</span><span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, ((speeds[i] ?? 0) / Math.max(1, ...speeds)) * 100)}%` }} /></span><b className="num">{speeds[i]}</b></p>)}
          </section>
        )}
        {before.length > 0 && (
          <section className="since">
            <h2>Repaired since last time</h2>
            <ul>{before.map((f) => { const ok = mended.includes(f); return <li key={f.id} className={ok ? 'ok' : undefined}>{ok ? <Icon name="check" /> : <span className="dot" aria-hidden="true" />}<span lang={learning} dir="ltr">{ok ? <Better {...f} /> : f.better}</span>{!ok && <span className="sm muted">still open</span>}</li>; })}</ul>
          </section>
        )}
        {mine && !review && <Missing talk={talk} before={round.number} label="Missing last time" />}
        {mine && <Version title="Your version" text={text} learning={learning} />}
        {mine && !review && <div className="check-too"><Button type="button" variant="secondary" onClick={onCheck}>Check this one too</Button></div>}
        {wants && <Segmented className="parts" label="What to look at" value={part} onChange={setPart} options={[{ value: 'mend', label: 'Your repairs' }, { value: 'ideal', label: <>Ideal<span className="more"> conversation</span></> }, { value: 'said', label: 'What was said' }]} />}
        {part === 'ideal' && <Ideal talk={talk} ideal={review?.ideal} failed={noIdeal} onAgain={() => setNoIdeal(false)} />}
        {part === 'said' && <Lines talk={talk} round={round} />}
        {/* It stays there while another part is looked at: a sentence said right is not forgotten. */}
        <div className="part" hidden={part !== 'mend'}>
        {left.length > 0 && <div className="mend-head"><h2>{count(left.reduce((n, g) => n + g.length, 0), 'thing')} to repair</h2>{kind !== 'write' && said.size > 0 && <p className="sm muted num" role="status">{left.filter(([f]) => said.has(f.id)).length} of {left.length} said right</p>}</div>}
        {review && !cards.length && <p className="muted none">Nothing to repair this time.</p>}
        {cards.length > 0 && (
          <ol className="mend">
            {cards.map((fixes) => {
              const [f] = fixes;
              if (out.has(f.id)) return <li key={f.id} className="out"><span className="muted">Removed.</span><Button type="button" variant="ghost" onClick={() => undo(f.id)}>Undo</Button></li>;
              const ok = said.has(f.id);
              return (
                <li key={f.id} className={ok ? 'ok' : undefined}>
                  <p className="its" lang={learning} dir="ltr">{ok && <Icon name="check" />}<Repaired {...f} learning={learning} /></p>
                  {!ok && fixes.map((one) => <Own key={one.id} native={native}><Mixed text={one.why} card={talk} /></Own>)}
                  <div className="repair">
                    {/* It stays there while another one listens, with what it has to say. */}
                    {kind !== 'write' && <div className="say-it" hidden={Boolean(saying) && saying !== f.id}><SayAgain quiet learning={learning} isRight={(s) => fixes.every((one) => isRepaired(s, one))} enough={(s) => wordCount(s) >= wordCount(f.better) && fixes.every((one) => isRepaired(s, one))} onRight={() => setSaid((was) => new Set([...was, f.id]))} onListening={(on) => listening(on ? f.id : null)} /></div>}
                    {saying !== f.id && <Hear text={f.better} learning={learning} label="Hear it right" />}
                    {saying !== f.id && !ok && <Button type="button" variant="ghost" onClick={() => drop(fixes)}>{kind === 'write' ? 'Leave it out' : 'I didn’t say that'}</Button>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {review && <section className="worked"><h2>What worked</h2><Own native={native}><Mixed text={review.praise} card={talk} /></Own></section>}
        {review && review.nicer.length > 0 && (
          <section className="nicer">
            <h2>People would say</h2>
            <ul className="rows">{review.nicer.map((n) => <li key={n.said}><p className="muted" lang={learning} dir="ltr">{n.said}</p><p><Sentence text={n.better} learning={learning} /><Hear text={n.better} learning={learning} /></p>{n.why && <Own native={native} className="sm muted"><Mixed text={n.why} card={talk} /></Own>}</li>)}</ul>
          </section>
        )}
        {again && used.length < scene.words.length && <p className="sm muted unused">Not used yet: {scene.words.filter((w) => !used.includes(w)).map((w, i) => <span key={w.term} lang={learning}>{i > 0 && ', '}{frameText(w.term)}</span>)}</p>}
        {/* It would only be copied before the second try. */}
        {model && !again && <Version title={kind === 'write' ? 'How a native speaker might write it' : 'How a native speaker might say it'} text={model} learning={learning} hear />}
        </div>
        {!mine && !wants && (
          <section className="whole">
            <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="reading" />{open ? 'Hide' : kind === 'chat' ? 'Read the conversation' : kind === 'tell' ? 'Read what I said' : 'Read what I wrote'}</Button>
            {open && (kind === 'chat' ? <Lines talk={talk} round={round} />
              : <p className="mine-text" lang={learning} dir="ltr">{text}</p>)}
          </section>
        )}
      </main>
      <div className="say go-on">
        <div className="col">
          {again && kind !== 'write' && <p className="sm muted">Saying it again is what makes you fluent.</p>}
          <Button type="button" variant="secondary" size="lg" onClick={again ? onDone : onAgain}>{again ? 'Done' : kind === 'tell' ? 'Once more from the start' : KIND[kind].again}{again && <Key>Esc</Key>}</Button>
          <Button type="button" size="lg" onClick={again ? onAgain : onDone}>{!again ? 'Done' : kind === 'tell' ? `Again, in ${clockOf(timeOf(talk.level, turn + 1))}` : kind === 'write' ? 'Write it better' : KIND[kind].again}<Key>Enter</Key></Button>
        </div>
      </div>
    </div>
  );
}

/** The conversation as it was, its words ready to be tapped. */
function Lines({ talk: { learning, scene }, round: { turns } }: { talk: TalkRow; round: TalkRound }) {
  const name = scene.partner?.name ?? 'Sam';
  const [raw, setRaw] = useState(false);
  return (
    <>
    {turns.some((t) => t.raw) && <Button type="button" variant="ghost" className="as-heard" aria-pressed={raw} onClick={() => setRaw(!raw)}><Icon name="mic" />{raw ? 'Hide what the microphone wrote' : 'Show what the microphone wrote'}</Button>}
    <ol className="bubbles">
      {turns.map((t, i) => (
        <li key={i} className={t.by}>
          {t.by === 'them' ? <><Face name={name} /><span className="who">{name}</span></> : <span className="sr">You</span>}
          <p><SaidBefore value={turns[i - 1]?.text ?? ''}><Sentence bare={t.by === 'me'} text={t.text} learning={learning} /></SaidBefore></p>
          {raw && t.raw && <p className="raw sm muted" lang={learning} dir="ltr">{t.raw}</p>}
        </li>
      ))}
    </ol>
    </>
  );
}

/** The better sentence with the repaired part marked. */
function Better({ better, to }: Pick<TalkFix, 'better' | 'to'>) {
  const at = lower(better).indexOf(lower(to));
  return at < 0 ? better : <>{better.slice(0, at)}<span className="right">{better.slice(at, at + to.length)}</span>{better.slice(at + to.length)}</>;
}

function Version({ title, text, learning, hear = false }: { title: string; text: string; learning: TalkRow['learning']; hear?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {});
  return (
    <section className="nicer">
      <div className="mend-head"><h2>{title}</h2><Button type="button" variant="ghost" onClick={copy}>{copied ? <><Icon name="check" />Copied</> : 'Copy'}</Button></div>
      <div className="model">{text.split(/\n+/).filter(Boolean).map((p, i) => <p key={i}><Sentence text={p} learning={learning} /></p>)}{hear && <Hear text={text} learning={learning} label="Hear all of it" />}</div>
    </section>
  );
}
