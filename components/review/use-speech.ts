import { useCallback, useEffect, useRef, useState } from 'react';
import { touch } from '@/lib/client/clock';
import { hush } from '@/lib/client/voice';
import { LEARNING_INFO, type Learning } from '@/lib/languages';
import { joinSpoken, tidySpoken } from '@/lib/core/spoken';
import type { Problem } from '@/lib/providers';

// TypeScript does not ship these: only Chrome, Edge and Safari have them.
interface Heard { readonly isFinal: boolean; readonly 0: { readonly transcript: string } }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<Heard> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}

export type SpeechTrouble = 'blocked' | 'unsupported' | 'offline' | 'no-service' | 'no-microphone';
/** What to tell the learner about each. */
export const SPEECH: Record<SpeechTrouble, Problem> = {
  blocked: { title: 'The browser is blocking the microphone.', fix: 'Click the icon at the left of the address bar, allow Microphone, then press Speak again. You can keep typing meanwhile.' },
  unsupported: { title: 'This browser can’t turn speech into text.', fix: 'Open KiboWeb in Chrome or Edge to speak. Typing works here.' },
  offline: { title: 'You’re offline.', fix: 'The browser needs the internet to turn speech into text. Connect, then press Speak again, or type your sentence.' },
  'no-service': { title: 'This browser couldn’t reach its speech service.', fix: 'Brave and browsers inside other apps don’t have one: open KiboWeb in Chrome to speak. If this is Chrome, a VPN, firewall or blocker may be stopping it. Typing works here.' },
  'no-microphone': { title: 'No microphone was found.', fix: 'Connect one, then press Speak again. You can keep typing meanwhile.' },
};
export interface Transcript { sure: string; rest: string }

const SILENCE = 6000;
/** How long someone may stop to think in the middle of a sentence. */
const THINKING = 10_000;
const recognition = () => {
  const w = window as typeof window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const TROUBLE: Record<string, SpeechTrouble> = { 'not-allowed': 'blocked', 'service-not-allowed': 'blocked', network: 'no-service', 'audio-capture': 'no-microphone' };

interface Events { /** `heardAt` is when the last word came, `raw` what the browser wrote before it was tidied. */ onText: (text: string, heardAt: number, raw: string) => void; onNothing: () => void; onTrouble: (trouble: SpeechTrouble) => void }

/** Before a pause ends the listening, this long it says so. */
export const WARNING = 2000;
/** With no word by then, it helps instead of only waiting. */
const SLOW = 7000;
/** For one sentence that the learner has in front of them. */
export const ONE_SENTENCE = { patience: 5000, first: 10_000 };
export interface Listen { /** How long a pause may last. */ patience?: number; /** How long the first word may take. */ first?: number; /** What was said is all there is to say. */ enough?: (said: string) => boolean }

/** Turns speech in one language into text. Exactly one event follows each `start` that is not cancelled. */
export function useSpeech(learning: Learning, events: Events, { patience = THINKING, first = SILENCE, enough }: Listen = {}) {
  /** Nothing said for a while, or the pause is about to end the listening. */
  const [quiet, setQuiet] = useState<'slow' | 'ending' | null>(null);
  const [transcript, setTranscript] = useState<Transcript>({ sure: '', rest: '' });
  const latest = useRef({ ...events, enough });
  useEffect(() => void (latest.current = { ...events, enough }));
  const session = useRef<{ stop: () => void; cancel: () => void } | null>(null);

  const start = useCallback(() => {
    session.current?.cancel();
    const Recogniser = recognition();
    if (!Recogniser) return latest.current.onTrouble('unsupported');
    hush();
    setTranscript({ sure: '', rest: '' });
    setQuiet(null);
    const rec = new Recogniser();
    let said = '';
    let raw = '';
    let over = false;
    let stopping = false;
    /** What was heard before the browser stopped by itself, and since. */
    let before: string[] = [];
    let now: string[] = [];
    let begun = Date.now();
    const until = begun + first;
    let heardAt = begun;
    const finish = (report: () => void) => {
      if (over) return;
      over = true;
      clearTimeout(silence);
      clearTimeout(warning);
      session.current = null;
      rec.abort();
      report();
    };
    const done = () => finish(() => (said ? latest.current.onText(said.charAt(0).toLocaleUpperCase(LEARNING_INFO[learning].speech) + said.slice(1), heardAt, raw) : latest.current.onNothing()));
    let silence = setTimeout(done, first);
    let warning = setTimeout(() => setQuiet('slow'), SLOW);
    rec.lang = LEARNING_INFO[learning].speech;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = ({ results }) => {
      touch();
      if (over) return;
      const all = Array.from(results);
      const text = (part: Heard[]) => part.map((r) => r[0].transcript);
      const sure = [...before, ...text(all.filter((r) => r.isFinal))];
      now = text(all);
      raw = joinSpoken([...before, ...now], learning);
      if (!raw) return;
      // “Uh” alone is not an answer yet, and still a sign of life.
      said = tidySpoken(raw, learning);
      heardAt = Date.now();
      clearTimeout(silence);
      clearTimeout(warning);
      setQuiet(null);
      if (patience < Infinity) {
        silence = setTimeout(done, patience);
        warning = setTimeout(() => setQuiet('ending'), patience - WARNING);
      } else warning = setTimeout(() => setQuiet('slow'), SLOW);
      const kept = tidySpoken(joinSpoken(sure, learning), learning);
      const whole = said === kept ? kept : kept.replace(/[.,…]+$/, '');
      // The end of what is sure can go again, when it turns out to be said twice.
      const shown = said.startsWith(whole) ? whole : '';
      setTranscript({ sure: shown, rest: said.slice(shown.length).trim() });
      if (latest.current.enough?.(said)) done();
    };
    rec.onerror = ({ error }) => {
      // Browsers say "network" too when they have no speech service, or cannot reach it, on a working connection.
      const trouble = error === 'network' && !navigator.onLine ? 'offline' : TROUBLE[error];
      if (trouble) finish(() => latest.current.onTrouble(trouble));
    };
    rec.onend = () => {
      // The browser stops by itself after a pause; the learner may only be thinking.
      // One that ends as soon as it begins would go round for ever.
      if (over || stopping || (!said && (Date.now() >= until || Date.now() - begun < 300))) return done();
      before = [...before, ...now];
      now = [];
      begun = Date.now();
      try {
        rec.start();
      } catch {
        done();
      }
    };
    session.current = {
      // The last words arrive after stopping; do not wait for them for ever.
      stop: () => { stopping = true; rec.stop(); setTimeout(done, 1500); },
      cancel: () => finish(() => {}),
    };
    rec.start();
  }, [learning, patience, first]);
  useEffect(() => () => session.current?.cancel(), []);

  return { transcript, quiet, start, stop: useCallback(() => session.current?.stop(), []), cancel: useCallback(() => session.current?.cancel(), []) };
}
