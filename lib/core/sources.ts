// The sources of the library: the language each one teaches, and how it is shown.
import type { SourceId } from '../contract';
import type { Learning } from '../languages';

interface SourceInfo {
  name: string;
  learning: Learning;
  /** One of them is drawn for an episode that brings no picture and has no topic. */
  symbols: string[];
  /** Its text was written by a machine and never corrected. */
  rough?: boolean;
  /** What to know about how its episodes go. */
  note?: string;
}

/** In the order they are shown. */
export const SOURCE_INFO: Record<SourceId, SourceInfo> = {
  bbc: { name: 'BBC 6 Minute English', learning: 'en', symbols: [] },
  teded: { name: 'TED-Ed', learning: 'en', symbols: [] },
  listening: { name: 'Listening Time', learning: 'en', symbols: ['💬', '☕', '🗽', '🚗', '🏕️', '🎒', '📻'] },
  shows: { name: 'Shows', learning: 'en', symbols: ['📺', '🎬', '🛋️', '🍿'] },
  slowgerman: { name: 'Slow German', learning: 'de', symbols: ['🥨', '🏰', '🚲', '🌲', '🍺', '🚆', '🧭'] },
  immer: { name: 'Immer wieder Deutsch', learning: 'de', symbols: ['🥐', '🛋️', '📱', '🌧️', '🚲', '🧺', '📦'] },
  sprechen: { name: 'Deutsch sprechen', learning: 'de', symbols: ['🗣️', '👄', '💬', '🎙️', '👂', '📣'], rough: true },
  escargot: { name: 'Escargot', learning: 'fr', symbols: ['🐌', '🥖', '🧀', '🗼', '⛵', '🎨', '🥐'] },
  coach: { name: 'Español Intermedio', learning: 'es', symbols: ['☕', '💃', '🌞', '📚', '🏖️', '🥘', '🎸'] },
  coachplus: { name: 'Español Avanzado', learning: 'es', symbols: ['🎙️', '💬', '📚', '🌶️', '🎭', '🗺️'] },
  principiante: { name: 'Podcast Italiano', learning: 'it', symbols: ['🍕', '🛵', '🎭', '🍋', '🏛️', '📖'] },
  onair: { name: 'Italiano ON-Air', learning: 'it', symbols: ['🎙️', '🍝', '🎶', '⛲', '🎬', '🍷'] },
  fluent: { name: 'Fluent Fiction', learning: 'tr', symbols: ['📖', '🎈', '⛴️', '🧿', '🍵', '🐈', '🕌'], note: 'You hear the story twice: first all of it in Turkish, then each sentence with its English. The text follows the second time, and here and there it is a few seconds off.' },
  haberler: { name: 'News in Simple Turkish', learning: 'tr', symbols: ['📰', '📻', '🗞️', '🌍', '🎙️'] },
};
export const sourcesOf = (learning: Learning): SourceId[] => (Object.keys(SOURCE_INFO) as SourceId[]).filter((s) => SOURCE_INFO[s].learning === learning);
