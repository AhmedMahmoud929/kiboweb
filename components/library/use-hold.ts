import { useEffect, useRef } from 'react';
import type { VideoPlayer } from './use-player';

/** Stops for a word or a translation, and goes on once it is closed. */
export function useHold({ playing, play, pause }: Pick<VideoPlayer, 'playing' | 'play' | 'pause'>) {
  const held = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (held.current) clearInterval(held.current); }, []);
  return () => {
    if (!playing || held.current) return;
    pause();
    let opened = false;
    let looks = 0;
    held.current = setInterval(() => {
      const open = document.querySelector('[data-layer]') !== null;
      opened ||= open;
      // Nothing opened: then there is nothing to wait for either.
      if (open || (!opened && ++looks < 5)) return;
      if (held.current) clearInterval(held.current);
      held.current = null;
      play();
    }, 200);
  };
}
