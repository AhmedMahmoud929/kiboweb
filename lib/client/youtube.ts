/** The part of YouTube's player that is used here. Its script brings no types. */
export interface Player {
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  setPlaybackRate(rate: number): void;
  /** From 0 to 100. */
  setVolume(volume: number): void;
  getCurrentTime(): number;
  destroy(): void;
}
export interface Events { onReady: () => void; onError: () => void; onStateChange: (event: { data: number }) => void }
interface Options { host: string; videoId: string; width: string; height: string; playerVars: Record<string, string | number>; events: Events }
interface Api { Player: new (element: HTMLElement, options: Options) => Player }
type WithApi = typeof window & { YT?: Partial<Api>; onYouTubeIframeAPIReady?: () => void };

const PATIENCE = 12_000;
let loading: Promise<Api> | null = null;

/** YouTube's player script, loaded when the first moment is played and never before. */
export function youtube(): Promise<Api> {
  loading ??= new Promise<Api>((resolve, reject) => {
    const page = window as WithApi;
    const fail = () => { loading = null; script.remove(); reject(new Error('YouTube’s player didn’t load')); };
    const timer = setTimeout(fail, PATIENCE);
    page.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(page.YT as Api); };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { clearTimeout(timer); fail(); };
    document.head.append(script);
  });
  return loading;
}

export const PLAYING = 1;
export const ENDED = 0;
export const watchLink = (video: string, from = 0) => `https://www.youtube.com/watch?v=${video}${from >= 1 ? `&t=${Math.floor(from)}s` : ''}`;
