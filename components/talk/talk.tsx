'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError, messageOf } from '@/lib/client/api';
import { flush, touch } from '@/lib/client/clock';
import { useKeys } from '@/lib/client/use-keys';
import type { ProviderId, TalkRound, TalkRow } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { problemOf } from '@/lib/providers';
import { Key, own, Trouble } from '../common';
import { useShell } from '../shell';
import { Place } from '../structures/place';
import { Chat } from './chat';
import { Feedback } from './feedback';
import { Goals, lessonsOf, picturesOf, Top, ToUse } from './parts';
import { clearDraft, Tell, Write, type Piece } from './piece';
import { KIND } from './words';

type Stage = { at: 'intro' | 'doing' | 'after' } | { at: 'reading' } | { at: 'failed'; reason: Reason | undefined };
const GIVE_UP = 90_000;

/** One scene: what it is about, doing it, the feedback, and doing it again. */
export function Talk({ talk: first, provider }: { talk: TalkRow; provider: ProviderId }) {
  const router = useRouter();
  const { toast } = useShell();
  const [talk, setTalk] = useState(first);
  const last = talk.rounds.at(-1);
  const begun = last?.doneAt === null && last.turns.some((t) => t.by === 'me');
  const free = !talk.scene.place;
  const [stage, setStage] = useState<Stage>({ at: last && last.doneAt !== null ? 'after' : begun ? 'doing' : 'intro' });
  const [resumed, setResumed] = useState(begun);
  const [piece, setPiece] = useState<Piece | null>(null);
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  const put = (round: TalkRound) => setTalk((t) => ({ ...t, rounds: [...t.rounds.filter((r) => r.id !== round.id), round] }));
  const leave = () => { flush(); router.push('/talk'); };
  const begin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      put(await api<TalkRound>('POST', `talk/${talk.id}`));
      setPiece(null);
      setResumed(false);
      setStage({ at: 'doing' });
      window.scrollTo(0, 0);
    } catch (e) {
      toast(messageOf(e));
    }
    setBusy(false);
  };
  // A blank page needs no introduction.
  const opened = useRef(false);
  useEffect(() => { if (free && stage.at === 'intro' && !opened.current) { opened.current = true; void begin(); } });

  const finish = async (made: Piece | null, check = made?.check ?? true) => {
    const control = new AbortController();
    stop.current = control;
    setPiece(made);
    if (check) setStage({ at: 'reading' });
    window.scrollTo(0, 0);
    touch();
    let late = false;
    const timer = setTimeout(() => { late = true; control.abort(); }, GIVE_UP);
    try {
      const round = await api<TalkRound>('POST', `talk/${talk.id}/finish`, { text: made?.text ?? null, seconds: made?.seconds ?? 0, check, aloud: made?.aloud ?? false }, control.signal);
      put(round);
      clearDraft(round.id);
      setStage({ at: 'after' });
      flush();
    } catch (e) {
      if (late || !control.signal.aborted) setStage({ at: 'failed', reason: late ? 'timeout' : e instanceof ApiError ? e.reason : undefined });
    } finally {
      clearTimeout(timer);
    }
  };
  const back = () => { stop.current?.abort(); setResumed(true); setStage({ at: 'doing' }); };
  /** The conversation itself is on the server: this one only holds it as it was. */
  const goBack = async () => { if (talk.kind === 'chat') { try { put(await api<TalkRound>('POST', `talk/${talk.id}`)); } catch { /* what is here is shown */ } } back(); };
  useKeys(stage.at === 'intro' ? { Enter: begin, Escape: leave } : stage.at === 'reading' ? { Escape: goBack } : stage.at === 'failed' ? { Enter: () => finish(piece), Escape: goBack } : {});

  if (stage.at === 'doing' && last) {
    if (talk.kind === 'chat') return <Chat key={last.id} talk={talk} round={last} quiet={resumed} provider={provider} onLeave={leave} onOver={() => void finish(null)} />;
    const Kind = talk.kind === 'tell' ? Tell : Write;
    return <Kind key={last.id} talk={talk} round={last} kept={piece} onLeave={leave} onDone={(made) => void finish(made)} />;
  }
  if (stage.at === 'after' && last)
    return <Feedback key={last.id} talk={talk} round={last} onAgain={begin} onDone={leave}
      onDropped={(ids) => last.review && put({ ...last, review: { ...last.review, fixes: last.review.fixes.filter((f) => !ids.includes(f.id)) } })} />;
  if (stage.at === 'reading' || stage.at === 'failed') {
    const problem = stage.at === 'failed' ? problemOf(stage.reason, provider) : null;
    return (
      <div className="rv nofoot tk">
        <Top label="Leave" onEnd={leave} esc={false} middle={<span className="sm muted">{talk.scene.title}</span>} />
        <main className="mid">
          {problem ? (
            <>
              <Trouble title="Your feedback didn’t arrive." fix={`${problem.title} ${problem.fix} What you ${talk.kind === 'write' ? 'wrote' : 'said'} is safe.`} />
              <div className="acts">
                <Button type="button" variant="ghost" size="lg" onClick={() => void finish(piece, false)}>Finish without it</Button>
                <Button type="button" variant="secondary" size="lg" onClick={goBack}>Go back<Key>Esc</Key></Button>
                <Button type="button" size="lg" autoFocus onClick={() => void finish(piece)}>Try again<Key>Enter</Key></Button>
              </div>
            </>
          ) : (
            <>
              <h1 role="status">{talk.kind === 'write' ? 'Reading your text' : 'Going over what you said'}</h1>
              <p className="muted mt-2">It takes a few seconds.</p>
              <div className="line mt-6" aria-hidden="true"><i /></div>
              <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={goBack}>Go back<Key>Esc</Key></Button></div>
            </>
          )}
        </main>
      </div>
    );
  }
  if (free) return null;
  const { scene, kind } = talk;
  return (
    <div className="rv nofoot tk">
      <Top label="Back" onEnd={leave} middle={<span className="sm muted">{KIND[kind].name}</span>} />
      <main>
        <Place pictures={picturesOf(scene.image?.url ?? null, scene.title)}><div className="cap own" {...own(talk.native)}>{scene.place}</div></Place>
        <div className="col intro">
          <h1 lang={talk.learning}>{scene.title}</h1>
          {scene.partner && <p className="muted">{kind === 'write' ? 'You write to' : 'You talk with'} <span lang={talk.learning}>{scene.partner.name}, {scene.partner.who}</span></p>}
          <Goals talk={talk} reached={[]} />
          <ToUse talk={talk} fixes={lessonsOf(talk, { number: talk.rounds.length + 1 })} text="" />
          <div className="acts"><Button type="button" size="lg" autoFocus aria-busy={busy} onClick={begin}>{KIND[kind].start}<Key>Enter</Key></Button></div>
        </div>
      </main>
    </div>
  );
}
