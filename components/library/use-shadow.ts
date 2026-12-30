import { useCallback, useEffect, useRef, useState } from 'react';
import { touch } from '@/lib/client/clock';
import { closeMic, openMic, record, type MicTrouble } from '@/lib/client/record';

export type Stage = 'listen' | 'echo' | 'speak' | 'yours';
export interface Now { stage: Stage; /** About how long it takes, in milliseconds. */ ms: number; round: number; /** How many rounds there are. */ of: number; /** The microphone, while speaking. */ mic: MediaStream | null }
interface Turn { over: boolean; next: () => void }
export interface Asked {
  /** Names the phrase. */
  phrase: string;
  rounds: number;
  /** The first round begins with saying it. */
  say: boolean;
  echo: boolean;
  /** How long the original takes, in milliseconds. */
  ms: number;
  /** Plays the original. Returns what stops it. */
  original: (done: () => void) => () => void;
  /** Something was said and recorded, told once. */
  onSaid: () => void;
  /** All rounds are done. */
  onDone: () => void;
}

/** Shadowing of one sentence: hear it, hear it again in silence, say it, hear yourself. Everything goes on by itself. */
export function useShadow() {
  const [now, setNow] = useState<Now | null>(null);
  const [problem, setProblem] = useState<MicTrouble | 'silence' | null>(null);
  /** The phrases that were said, each with the last recording. */
  const [voices, setVoices] = useState<ReadonlyMap<string, string>>(new Map());
  const urls = useRef<string[]>([]);
  const turn = useRef<Turn | null>(null);

  const stop = useCallback(() => {
    if (!turn.current) return;
    turn.current.over = true;
    turn.current.next();
    turn.current = null;
    setNow(null);
  }, []);
  useEffect(() => () => { stop(); urls.current.forEach((u) => URL.revokeObjectURL(u)); }, [stop]);

  const start = useCallback(async ({ phrase, rounds, say, echo, ms, original, onSaid, onDone }: Asked) => {
    stop();
    setProblem(null);
    const mine: Turn = { over: false, next: () => {} };
    turn.current = mine;
    /** One stage. It ends by itself, or when the learner goes on. False when shadowing was stopped meanwhile. */
    const step = (stage: Stage, long: number, round: number, begin: (done: () => void) => () => void, mic: MediaStream | null = null) => new Promise<boolean>((resolve) => {
      let ended = false;
      let clean: (() => void) | null = null;
      const done = () => {
        if (ended) return;
        ended = true;
        clean?.();
        resolve(!mine.over);
      };
      mine.next = done;
      touch();
      setNow({ stage, ms: long, round, of: rounds, mic });
      clean = begin(done);
      if (ended) clean();
    });
    const wait = (long: number) => (done: () => void) => { const timer = setTimeout(done, long); return () => clearTimeout(timer); };
    const quit = (why: MicTrouble | 'silence') => { if (mine.over) return; stop(); setProblem(why); };

    // Asked for before anything plays, so that a question of the browser does not come in the middle.
    try { closeMic(await openMic()); } catch (why) { return quit(why as MicTrouble); }
    if (mine.over) return;
    let said = false;
    for (let round = 1; round <= rounds; round++) {
      const heard = !say || round > 1;
      if (heard && !(await step('listen', ms, round, original))) return;
      // Closed again after speaking: headphones with a microphone sound worse while it is open.
      const opening = openMic();
      opening.catch(() => {});
      if (heard && echo && !(await step('echo', ms, round, wait(ms)))) return void opening.then(closeMic, () => {});
      let mic: MediaStream;
      try { mic = await opening; } catch (why) { return quit(why as MicTrouble); }
      if (mine.over) return closeMic(mic);
      let keep: (voice: Blob | null) => void = () => {};
      const recorded = new Promise<Blob | null>((resolve) => { keep = resolve; });
      let ended = false;
      let skipped = false;
      const goOn = await step('speak', ms * 1.3 + 600, round, (done) => {
        const end = record(mic, ms, (blob) => { ended = true; keep(blob); done(); });
        return () => { skipped = !ended; end(); };
      }, mic);
      const voice = await recorded;
      closeMic(mic);
      if (!goOn || mine.over) return;
      if (!voice) {
        // Gone past on purpose, or nobody is there.
        if (skipped) continue;
        return quit('silence');
      }
      if (!said) onSaid();
      said = true;
      const url = URL.createObjectURL(voice);
      urls.current.push(url);
      setVoices((v) => new Map(v).set(phrase, url));
      const sound = new Audio(url);
      if (!(await step('yours', ms * 1.2, round, (done) => { sound.onended = done; sound.onerror = done; sound.play().catch(done); return () => sound.pause(); }))) return;
    }
    if (mine.over) return;
    turn.current = null;
    setNow(null);
    onDone();
  }, [stop]);

  return { now, problem, voices, start, stop, next: useCallback(() => turn.current?.next(), []), forget: useCallback(() => setProblem(null), []) };
}
