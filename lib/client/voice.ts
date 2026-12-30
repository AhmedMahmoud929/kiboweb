import type { Voice } from '../contract';
import { LEARNING_INFO, type Learning } from '../languages';
import { touch } from './clock';

const RATE: Record<Voice, number> = { slow: 0.7, normal: 0.95, fast: 1.15 };

/** Someone with a voice of their own: a man or a woman, always the same one for the same name. */
export interface Speaker { voice?: 'woman' | 'man' | undefined; name: string; /** Beside the speed the learner chose. */ pace?: number }
/** A voice doesn't say whose it is, so the names Windows, Edge, Chrome and Apple use are known here. */
const WOMEN = /\b(aria|jenny|michelle|emma|ava|sonia|libby|natasha|clara|zira|hazel|susan|samantha|karen|moira|katja|amala|seraphina|hedda|anna|denise|eloise|vivienne|hortense|julie|amelie|elvira|ximena|helena|laura|dalia|paloma|elsa|isabella|francisca|thalita|raquel|colette|fenna|xiaoxiao|xiaoyi|nanami|sunhi|svetlana|emel|female)\b/i;
const MEN = /\b(guy|andrew|brian|christopher|eric|roger|steffan|ryan|thomas|william|liam|david|mark|george|james|daniel|alex|fred|conrad|killian|florian|stefan|henri|remy|paul|alvaro|pablo|jorge|diego|giuseppe|cosimo|antonio|duarte|maarten|yunxi|yunjian|yunyang|keita|injoon|hyunsu|dmitry|ahmet|male)\b/i;

/** The best voice of this computer for a language; the online ones sound far better than the old offline ones. */
function pick(speech: string, speaker?: Speaker): SpeechSynthesisVoice | undefined {
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const all = speechSynthesis.getVoices();
  const exact = all.filter((v) => tag(v) === speech.toLowerCase());
  // Another country's accent is still better than the wrong language.
  const voices = exact.length ? exact : all.filter((v) => tag(v).startsWith(speech.slice(0, 2)));
  if (speaker) {
    const natural = voices.filter((v) => /natural/i.test(v.name) && !/multilingual/i.test(v.name));
    const best = natural.length ? natural : voices;
    const theirs = speaker.voice ? best.filter((v) => (speaker.voice === 'man' ? MEN : WOMEN).test(v.name)) : best;
    const from = theirs.length ? theirs : speaker.voice ? voices.filter((v) => (speaker.voice === 'man' ? MEN : WOMEN).test(v.name)) : [];
    const one = from[[...speaker.name].reduce((n, c) => n + c.charCodeAt(0), 0) % Math.max(1, from.length)];
    if (one) return one;
  }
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
export function speakAll(texts: string[], speed: Voice, learning: Learning, onAt: (index: number | null, cut?: boolean) => void, /** Who says each one; without it the usual voice. */ by?: (index: number) => Speaker | undefined) {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const { speech } = LEARNING_INFO[learning];
  texts.forEach((text, i) => {
    const speaker = by?.(i);
    const voice = pick(speech, speaker);
    const said = new SpeechSynthesisUtterance(text);
    said.lang = speech;
    said.rate = RATE[speed] * (speaker?.pace ?? 1);
    if (voice) said.voice = voice;
    // Listening counts as studying.
    said.onstart = () => { touch(); onAt(i); };
    if (i === texts.length - 1) said.onend = () => onAt(null);
    said.onerror = ({ error }) => onAt(null, error === 'canceled' || error === 'interrupted');
    speechSynthesis.speak(said);
  });
}
