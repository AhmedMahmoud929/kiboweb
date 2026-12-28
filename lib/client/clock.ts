// Counts the time spent studying. It pauses after a minute without activity (later where there is text to read), while the tab is hidden and on pages that are not study.
import { api } from './api';

/** Looking at numbers or changing settings is not study. */
const NOT_STUDY = ['/progress', '/settings', '/usage', '/welcome', '/stories/setup', '/widget', '/studio'];
/** Whether time on this page counts. A new page counts unless it is listed here. */
export const isStudy = (path: string) => path !== '/' && !NOT_STUDY.some((page) => path === page || path.startsWith(`${page}/`));

const IDLE = 60_000;
/** A screen of text that nobody touches counts no longer than this. */
const LONGEST = 4 * 60_000;
/** Slow on purpose, so that a learner who reads carefully is still counted. */
const WORDS_A_MINUTE = 90;
/** How long someone can be there without a touch, with this many words on the screen. */
export const patience = (words: number) => Math.min(LONGEST, Math.max(IDLE, (words / WORDS_A_MINUTE) * 60_000));

/** The words that can be read now, without moving. A long text is marked with `data-reading`, and its children are its lines or paragraphs. */
function wordsOnScreen(): number {
  let words = 0;
  for (const text of document.querySelectorAll('[data-reading]')) {
    const box = text.getBoundingClientRect();
    const top = Math.max(0, box.top);
    const bottom = Math.min(innerHeight, box.bottom);
    for (const part of text.children) {
      const { top: from, bottom: to, height } = part.getBoundingClientRect();
      const shown = Math.min(to, bottom) - Math.max(from, top);
      if (shown > 0) words += ((part.textContent ?? '').split(/\s+/).length * shown) / height;
    }
  }
  return words;
}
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
    if (!isStudy(location.pathname) || document.hidden) return;
    const still = Date.now() - active;
    // Measured only when it matters: without a touch, the text on the screen stays the same.
    if (still > LONGEST || (still > IDLE && still > patience(wordsOnScreen()))) return;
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
