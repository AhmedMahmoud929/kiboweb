import type { Voice } from '../contract';
import { LEARNING_INFO, type Learning } from '../languages';
import { touch } from './clock';

const RATE: Record<Voice, number> = { slow: 0.7, normal: 0.95, fast: 1.15 };

/** The best voice of this computer for a language; the online ones sound far better than the old offline ones. */
function pick(speech: string): SpeechSynthesisVoice | undefined {
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const all = speechSynthesis.getVoices();
  const exact = all.filter((v) => tag(v) === speech.toLowerCase());
  // Another country's accent is still better than the wrong language.
  const voices = exact.length ? exact : all.filter((v) => tag(v).startsWith(speech.slice(0, 2)));
  return voices.find((v) => /natural/i.test(v.name)) ?? voices.find((v) => /google/i.test(v.name)) ?? voices.find((v) => v.default) ?? voices[0];
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function speak(text: string, speed: Voice, learning: Learning) {
  if (!canSpeak()) return;
  touch();
  speechSynthesis.cancel();
  const said = new SpeechSynthesisUtterance(text);
  const { speech } = LEARNING_INFO[learning];
  said.lang = speech;
  said.rate = RATE[speed];
  const voice = pick(speech);
  if (voice) said.voice = voice;
  speechSynthesis.speak(said);
}
export const hush = () => canSpeak() && speechSynthesis.cancel();

/** Reads one text after another. `onAt` gets the number of the one being read, and null at the end; `cut` says that something else stopped it. */
export function speakAll(texts: string[], speed: Voice, learning: Learning, onAt: (index: number | null, cut?: boolean) => void) {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const { speech } = LEARNING_INFO[learning];
  const voice = pick(speech);
  texts.forEach((text, i) => {
    const said = new SpeechSynthesisUtterance(text);
    said.lang = speech;
    said.rate = RATE[speed];
    if (voice) said.voice = voice;
    // Listening counts as studying.
    said.onstart = () => { touch(); onAt(i); };
    if (i === texts.length - 1) said.onend = () => onAt(null);
    said.onerror = ({ error }) => onAt(null, error === 'canceled' || error === 'interrupted');
    speechSynthesis.speak(said);
  });
}
