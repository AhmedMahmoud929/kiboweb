'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { decode, findVoice, pack, sendFile } from '@/lib/client/songs';
import type { EngineState, Song } from '@/lib/contract';
import { Bar } from '../common';
import { Icon } from '../icon';
import { Cover } from './cover';

const LOOK_MS = 700;
const MB = 1_000_000;
type Step = { at: 'start' } | { at: 'tool'; done: number; all: number } | { at: 'reading' } | { at: 'voice'; done: number; all: number; card: boolean; left: number | null } | { at: 'saving' } | { at: 'failed'; why: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const leftIn = (seconds: number) => (seconds < 60 ? `About ${Math.max(5, Math.ceil(seconds / 5) * 5)} seconds left` : `About ${Math.round(seconds / 60)} min left`);

/** Takes the music out of a song. It begins by itself and opens the song when it is done. */
export function TakeOut({ song }: { song: Song }) {
  const { id, title } = song;
  const [step, setStep] = useState<Step>({ at: 'start' });
  const running = useRef<AbortController | null>(null);
  // Pages after this one may need YouTube again, so they are loaded afresh.
  const open = useCallback(() => location.assign(`/song/${id}`), [id]);

  const begin = useCallback(async () => {
    running.current?.abort();
    const mine = new AbortController();
    running.current = mine;
    const show = (next: Step) => { if (!mine.signal.aborted) setStep(next); };
    try {
      let engine = await api<EngineState>('POST', 'studio/engine');
      while (engine.state === 'getting') {
        show({ at: 'tool', done: engine.done, all: engine.all });
        await wait(LOOK_MS);
        if (mine.signal.aborted) return;
        engine = await api<EngineState>('GET', 'studio/engine');
      }
      if (engine.state !== 'ready') throw new Error('The tool that finds the voice couldn’t be downloaded. Check your connection and try again.');
      show({ at: 'reading' });
      const file = await fetch(`/api/studio/${id}/sound?of=sound`, { signal: mine.signal });
      if (!file.ok) throw new Error('The sound of this song isn’t here. Add it again.');
      const sound = await decode(await file.arrayBuffer()).catch(() => { throw new Error('This file can’t be read. Try the song as an MP3.'); });
      if (mine.signal.aborted) return;
      let first = 0;
      const voice = await findVoice(sound, (done, all, card) => {
        // The first piece also warms everything up, so the time is told from the second one on.
        if (done === 1) first = performance.now();
        show({ at: 'voice', done, all, card, left: done > 1 ? ((performance.now() - first) / (done - 1) / 1000) * (all - done) : null });
      }, mine.signal);
      show({ at: 'saving' });
      const { blob, type } = await pack(voice);
      if (mine.signal.aborted) return;
      await sendFile(id, 'voice', blob, type);
      if (!mine.signal.aborted) open();
    } catch (error) {
      show({ at: 'failed', why: messageOf(error) });
    }
  }, [id, open]);
  useEffect(() => { void begin(); return () => running.current?.abort(); }, [begin]);

  if (step.at === 'failed')
    return (
      <main className="fin nofoot taking">
        <Cover song={song} />
        <h1>The music is still in it</h1>
        <p className="muted mt-2" role="alert">{step.why}</p>
        <div className="acts"><Button type="button" variant="secondary" size="lg" onClick={open}>Open it with its music</Button><Button type="button" size="lg" onClick={() => { setStep({ at: 'start' }); void begin(); }}><Icon name="retry" />Try again</Button></div>
      </main>
    );
  const [value, max, told] = step.at === 'tool' ? [step.done, step.all, `Getting the tool that finds the voice, only this once: ${Math.round(step.done / MB)} of ${Math.round(step.all / MB)} MB`]
    : step.at === 'voice' ? [step.done, step.all, step.left === null ? 'Finding the voice' : leftIn(step.left)]
    : step.at === 'saving' ? [1, 1, 'Saving the voice'] : [0, 1, step.at === 'reading' ? 'Opening the song' : 'Getting ready'];
  return (
    <main className="fin nofoot taking">
      <Cover song={song} />
      <h1>Taking the music out of <span lang={song.learning}>{title}</span></h1>
      <Bar label="How far it is" value={value} max={max} />
      <p className="muted num" role="status">{told}</p>
      {step.at === 'voice' && !step.card && <p className="sm muted">Your browser can’t use the graphics card here, so this takes longer than the song itself.</p>}
      <p className="sm muted">Keep this page open. It is done once, and the song stays on your computer.</p>
      <div className="acts"><Button type="button" variant="ghost" size="lg" onClick={() => { running.current?.abort(); open(); }}>Stop and keep the music</Button></div>
    </main>
  );
}
