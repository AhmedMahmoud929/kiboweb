// Counts the time spent studying. It pauses after a minute without activity (later where there is text to read), while the tab is hidden and on pages that are not study.
import type { StudyToday } from '../contract';
import { dayNumber } from '../days';
import { api } from './api';

/** Where something is practised, read or heard. Choosing from a list, adding words, looking at numbers and changing settings is not study. */
const STUDY = [/^\/(review|practice)$/, /^\/(episode|song|story|talk|words)\/[^/]+$/, /^\/structures\/(?!new$)[^/]+$/, /^\/add\/check$/];
/** Whether time on this page counts. A new page does not count unless it is listed here. */
export const isStudy = (path: string) => STUDY.some((page) => page.test(path));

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
/** Whether what plays was just heard: it can go round and round in an empty room. */
let round = false;

/** Anything that shows someone is there: also called while listening or reading aloud. */
export const touch = () => void (active = Date.now());
/** Tells the clock that an episode started or stopped, so that its time is counted as watching. */
export function watch(on: boolean) {
  if (on === playing) return;
  flush();
  playing = on;
}
/** Tells the clock that what plays now was just played: then the learner has to show that they are there. */
export const repeating = (on: boolean) => void (round = on);
/** Seconds of study counted since the page was opened. */
export const studiedSeconds = () => total;

/** `on` while time is counted, `still` when nobody seems to be there, `off` on a page that is not study. */
export type Counting = 'on' | 'still' | 'off';
export interface StudyNow extends StudyToday { counting: Counting }
/** Sent, and not answered yet. */
let sending = 0;
/** What the server said last. It knows the other tabs and what was logged by hand. */
let saved: StudyToday | null = null;
let counting: Counting = 'off';
let shown: StudyNow | null = null;
const watchers = new Set<() => void>();
function show() {
  shown = saved && { ...saved, seconds: saved.seconds + sending + unsent, total: saved.total + sending + unsent, counting };
  for (const tell of watchers) tell();
}
/** Today's study up to this second, or null before the server said anything. */
export const studyNow = () => shown;
export function onStudy(tell: () => void): () => void {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}
export function setStudy(today: StudyToday) {
  saved = today;
  show();
}

/** Sends what is not saved yet. */
export function flush(): Promise<unknown> | undefined {
  const seconds = Math.min(60, unsent);
  if (seconds < 1) return;
  unsent = 0;
  sending += seconds;
  return api<StudyToday>('POST', 'activity', { tick: seconds, library: playing })
    .then((today) => { sending -= seconds; setStudy(today); }, () => { sending -= seconds; unsent += seconds; });
}
/** Saves what is left, and asks how much today has: the plan or the time may have been changed somewhere else. */
export const refreshStudy = () => void (flush() ?? api<StudyToday>('GET', 'activity').then(setStudy, () => {}));

function countingNow(): Counting {
  // The end of a session, waiting for the AI, a dialog that asks something: marked with `data-not-study`. A dialog that teaches has `data-study`.
  if (!isStudy(location.pathname) || (document.querySelector('[data-not-study]') && !document.querySelector('[data-study]'))) return 'off';
  const still = Date.now() - active;
  // Measured only when it matters: without a touch, the text on the screen stays the same.
  return still > LONGEST || (still > IDLE && still > patience(wordsOnScreen())) ? 'still' : 'on';
}

export function startClock(): () => void {
  touch();
  const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;
  for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
  const timer = setInterval(() => {
    if (playing && !round) touch();
    if (document.hidden) return;
    const before = counting;
    counting = countingNow();
    // Midnight: the new day starts from zero.
    if (saved && saved.day !== dayNumber(Date.now())) saved = { ...saved, day: dayNumber(Date.now()), seconds: 0 };
    if (counting === 'on') {
      total++;
      if (++unsent >= SEND_EVERY) flush();
    }
    if (counting === 'on' || counting !== before) show();
  }, 1000);
  document.addEventListener('visibilitychange', refreshStudy);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', refreshStudy);
    for (const e of events) window.removeEventListener(e, touch, { capture: true });
  };
}
