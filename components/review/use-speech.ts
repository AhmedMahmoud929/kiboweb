import { useCallback, useEffect, useRef, useState } from 'react';
import { touch } from '@/lib/client/clock';
import { hush } from '@/lib/client/voice';
import { LEARNING_INFO, type Learning } from '@/lib/languages';
import { joinSpoken } from '@/lib/core/spoken';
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

interface Events { onText: (text: string) => void; onNothing: () => void; onTrouble: (trouble: SpeechTrouble) => void }

/** Turns speech in one language into text. Exactly one event follows each `start` that is not cancelled. `patience` is how long a pause may last. */
export function useSpeech(learning: Learning, events: Events, patience = THINKING) {
  const [transcript, setTranscript] = useState<Transcript>({ sure: '', rest: '' });
  const latest = useRef(events);
  useEffect(() => void (latest.current = events));
  const session = useRef<{ stop: () => void; cancel: () => void } | null>(null);

  const start = useCallback(() => {
    session.current?.cancel();
    const Recogniser = recognition();
    if (!Recogniser) return latest.current.onTrouble('unsupported');
    hush();
    setTranscript({ sure: '', rest: '' });
    const rec = new Recogniser();
    let said = '';
    let over = false;
    let stopping = false;
    /** What was heard before the browser stopped by itself, and since. */
    let before: string[] = [];
    let now: string[] = [];
    const finish = (report: () => void) => {
      if (over) return;
      over = true;
      clearTimeout(silence);
      session.current = null;
      rec.abort();
      report();
    };
    const done = () => finish(() => (said ? latest.current.onText(said.charAt(0).toUpperCase() + said.slice(1)) : latest.current.onNothing()));
    let silence = setTimeout(done, SILENCE);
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
      said = joinSpoken([...before, ...now], learning);
      if (!said) return;
      clearTimeout(silence);
      silence = setTimeout(done, patience);
      const kept = joinSpoken(sure, learning);
      const shown = said === kept ? kept : kept.replace(/[.…]+$/, '');
      setTranscript({ sure: shown, rest: said.slice(shown.length).trim() });
    };
    rec.onerror = ({ error }) => {
      // Browsers say "network" too when they have no speech service, or cannot reach it, on a working connection.
      const trouble = error === 'network' && !navigator.onLine ? 'offline' : TROUBLE[error];
      if (trouble) finish(() => latest.current.onTrouble(trouble));
    };
    rec.onend = () => {
      // The browser stops by itself after a pause; the learner may only be thinking.
      if (over || stopping || !said) return done();
      before = [...before, ...now];
      now = [];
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
  }, [learning, patience]);
  useEffect(() => () => session.current?.cancel(), []);

  return { transcript, start, stop: useCallback(() => session.current?.stop(), []), cancel: useCallback(() => session.current?.cancel(), []) };
}
