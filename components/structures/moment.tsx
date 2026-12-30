'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { watchLink } from '@/lib/client/youtube';
import type { Moment } from '@/lib/contract';
import { stillsOf } from '@/lib/core/pictures';
import { Icon } from '../icon';
import { usePlayer } from '../library/use-player';

const SLOW = 0.75;
const nothing = () => {};

/** The seconds of the video, or the audio, in which the sentence is said, played at once and again with `play`. */
export function useMoment({ video, audio, from, to }: Moment, rate = 1) {
  const { box, state, playing, playSpan } = usePlayer(video, from, rate, nothing, { audio, library: false });
  const play = () => playSpan(from, to, nothing);
  useEffect(() => playSpan(from, to, nothing), [playSpan, from, to]);
  return { box, state, playing, play };
}

/** Plays the moment inside a lesson. It is only loaded when it is asked for, or at once when it is `open`. */
export function MomentPlayer({ moment, open: opened = false }: { moment: Moment; open?: boolean }) {
  const [open, setOpen] = useState(opened);
  if (!open) return <Button type="button" variant="secondary" className="moment-open" onClick={() => setOpen(true)}><Icon name={moment.audio ? 'sound' : 'play'} />{moment.audio ? 'Hear this moment' : 'Watch this moment'}</Button>;
  return <Playing moment={moment} focus={!opened} onClose={() => setOpen(false)} />;
}

function Playing({ moment, focus, onClose }: { moment: Moment; /** What was pressed is gone, so its keys go on here. */ focus: boolean; onClose: () => void }) {
  const [slow, setSlow] = useState(false);
  const { box, state, play } = useMoment(moment, slow ? SLOW : 1);
  const failed = state === 'failed';
  return (
    <div className="moment">
      {!moment.audio && <div className="screen" ref={box} hidden={failed} aria-label="Video" />}
      {failed && <p className="sm" role="status">{moment.audio ? 'This episode can’t be played now. Check your connection.' : 'This video can’t be played here. Its owner may not allow it, or YouTube can’t be reached.'}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {failed && moment.audio ? null : failed ? <a className={buttonVariants({ variant: 'secondary' })} href={watchLink(moment.video, moment.from)} target="_blank" rel="noreferrer"><Icon name="play" />Open it on YouTube</a> : (
          <>
            <Button type="button" variant="secondary" autoFocus={focus} disabled={state !== 'ready'} onClick={play}><Icon name="retry" />Again</Button>
            <Button type="button" variant="ghost" aria-pressed={slow} disabled={state !== 'ready'} onClick={() => { setSlow(!slow); play(); }}>{slow ? 'Normal speed' : 'Slower'}</Button>
          </>
        )}
        <Button type="button" variant="ghost" className="ml-auto" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

/** The moment as the scene of a page. Until the video is there, and when it is not, `otherwise` stands in its place. */
export function MomentScene({ player: { box, state }, video, otherwise, children }: { player: Pick<ReturnType<typeof useMoment>, 'box' | 'state'>; video: string; otherwise: ReactNode; children: ReactNode }) {
  if (state === 'failed') return otherwise;
  return (
    <div className="scene reel">
      <div className="screen">
        <div ref={box} />
        {state !== 'ready' && <span className="still" role="status" aria-label="Loading the video" style={{ backgroundImage: stillsOf(video).map((url) => `url(${url})`).join() }}><span className="spin" /></span>}
      </div>
      {children}
    </div>
  );
}
