// Counts the time spent studying. It pauses after a minute without activity, while the tab is hidden and on pages that are not study.
import { api } from './api';

/** Looking at numbers or changing settings is not study. */
const NOT_STUDY = ['/progress', '/settings', '/usage', '/welcome', '/stories/setup', '/widget', '/studio'];
/** Whether time on this page counts. A new page counts unless it is listed here. */
export const isStudy = (path: string) => path !== '/' && !NOT_STUDY.some((page) => path === page || path.startsWith(`${page}/`));

const IDLE = 60_000;
const SEND_EVERY = 15;

let active = 0;
let unsent = 0;
let total = 0;
/** Whether an episode of the library is playing. */
let playing = false;

/** Anything that shows someone is there: also called while listening or reading aloud. */
export const touch = () => void (active = Date.now());
/** Tells the clock that an episode started or stopped, so that its time is counted as watching. */
export function watch(on: boolean) {
  if (on === playing) return;
  flush();
  playing = on;
  touch();
}
/** Seconds of study counted since the page was opened. */
export const studiedSeconds = () => total;

/** Sends what is not saved yet. */
export function flush(): Promise<unknown> | undefined {
  const seconds = Math.min(60, unsent);
  if (seconds < 1) return;
  unsent = 0;
  return api('POST', 'activity', { tick: seconds, library: playing }).catch(() => (unsent += seconds));
}

export function startClock(): () => void {
  touch();
  const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;
  for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
  const timer = setInterval(() => {
    if (playing) touch();
    if (!isStudy(location.pathname) || document.hidden || Date.now() - active > IDLE) return;
    total++;
    if (++unsent >= SEND_EVERY) flush();
  }, 1000);
  document.addEventListener('visibilitychange', flush);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', flush);
    for (const e of events) window.removeEventListener(e, touch, { capture: true });
  };
}
