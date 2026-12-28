import { ENDED, PLAYING, type Events, type Player } from './youtube';

const PAUSED = 2;

/** An episode that is only heard, played by the browser from where its makers keep it. It is moved like YouTube's player. */
export function audioPlayer(url: string, { onReady, onError, onStateChange }: Events): Player {
  const sound = new Audio();
  const listening = new AbortController();
  const on = (name: keyof HTMLMediaElementEventMap, then: () => void, once = false) => sound.addEventListener(name, then, { signal: listening.signal, once });
  on('loadedmetadata', onReady, true);
  on('error', onError);
  on('playing', () => onStateChange({ data: PLAYING }));
  on('pause', () => { if (!sound.ended) onStateChange({ data: PAUSED }); });
  on('ended', () => onStateChange({ data: ENDED }));
  sound.preload = 'auto';
  sound.src = url;
  return {
    seekTo: (seconds) => { sound.currentTime = seconds; },
    playVideo: () => void sound.play().catch(() => {}),
    pauseVideo: () => sound.pause(),
    setPlaybackRate: (rate) => { sound.playbackRate = rate; },
    // Squared, because the ear hears half the volume as almost all of it.
    setVolume: (volume) => { sound.volume = (volume / 100) ** 2; },
    getCurrentTime: () => sound.currentTime,
    destroy: () => { listening.abort(); sound.pause(); sound.removeAttribute('src'); sound.load(); },
  };
}
