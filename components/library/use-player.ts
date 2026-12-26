import { useCallback, useEffect, useRef, useState } from 'react';
import { touch, watch } from '@/lib/client/clock';
import { hush } from '@/lib/client/voice';
import { PLAYING, youtube, type Player } from '@/lib/client/youtube';

const ENDED = 0;
/** How often the time is looked at; a sentence has to stop where it ends. */
const LOOK_MS = 40;
/** The page only needs to know it now and then. */
const SHOW_EVERY = 5;
interface Span { from: number; to: number; /** The player has arrived there: until then it still tells the old time. */ there: boolean; end: () => void }

/** One video that the page can follow and move. It is only loaded when it is first played. `library` counts its time as watching. */
export function usePlayer(video: string, start: number, rate: number, onEnd: () => void, library = true) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const from = useRef(start);
  const span = useRef<Span | null>(null);
  const speed = useRef(rate);
  const ended = useRef(onEnd);
  useEffect(() => void (ended.current = onEnd));
  const [state, setState] = useState<'poster' | 'loading' | 'ready' | 'failed'>('poster');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(start);
  const loaded = state !== 'poster';

  useEffect(() => {
    if (!loaded) return;
    let gone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const finish = () => {
      const part = span.current;
      span.current = null;
      player.current?.pauseVideo();
      part?.end();
    };
    youtube().then((api) => {
      if (gone || !box.current) return;
      // The player takes the place of this element, so React must not know it.
      const place = document.createElement('div');
      box.current.append(place);
      const made = new api.Player(place, {
        host: 'https://www.youtube-nocookie.com', videoId: video, width: '100%', height: '100%',
        playerVars: { start: Math.floor(from.current), rel: 0, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => {
            if (gone) return;
            player.current = made;
            setState('ready');
            if (from.current) made.seekTo(from.current, true);
            made.setPlaybackRate(speed.current);
            made.playVideo();
            let looks = 0;
            timer = setInterval(() => {
              const at = made.getCurrentTime();
              const part = span.current;
              if (part && !part.there) part.there = at >= part.from - 1 && at < part.to - 0.05;
              else if (part && at >= part.to) return finish();
              if (++looks % SHOW_EVERY === 0) setTime(at);
            }, LOOK_MS);
          },
          onError: () => !gone && setState('failed'),
          onStateChange: ({ data }) => {
            if (gone) return;
            const on = data === PLAYING;
            setPlaying(on);
            if (library) watch(on);
            else touch();
            if (data !== ENDED) return;
            if (span.current) finish();
            else ended.current();
          },
        },
      });
    }, () => !gone && setState('failed'));
    return () => {
      gone = true;
      clearInterval(timer);
      watch(false);
      player.current?.destroy();
      player.current = null;
    };
  }, [video, loaded, library]);

  const play = useCallback(() => { hush(); if (player.current) player.current.playVideo(); else setState((s) => (s === 'poster' ? 'loading' : s)); }, []);
  const pause = useCallback(() => player.current?.pauseVideo(), []);
  const move = useCallback((to: number) => {
    hush();
    setTime(to);
    from.current = to;
    // Before the first play, it begins there.
    if (!player.current) return setState((s) => (s === 'poster' ? 'loading' : s));
    player.current.seekTo(to, true);
    player.current.playVideo();
  }, []);
  const seek = useCallback((to: number) => { span.current = null; move(to); }, [move]);
  /** Plays from one time to another, stops there and tells it. */
  const playSpan = useCallback((a: number, b: number, end: () => void) => { span.current = { from: a, to: b, there: false, end }; move(a); }, [move]);
  /** Forgets where it should stop. */
  const free = useCallback(() => void (span.current = null), []);
  useEffect(() => { speed.current = rate; player.current?.setPlaybackRate(rate); }, [rate]);
  return { box, state, playing, time, play, pause, seek, playSpan, free };
}

export type VideoPlayer = ReturnType<typeof usePlayer>;
