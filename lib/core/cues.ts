// Captions with their times, and where a sentence of the text was said.
import { letters } from './term';
import { cleanTranscript } from './transcript';

/** One line of captions. Times are in seconds. */
export interface Cue {
  from: number; to: number; text: string;
  /** The same in English, for a line that still waits for its time: the English is what a machine heard right. */
  english?: string;
}

/** The id in the address of a YouTube video, whatever its form. Null for any other text. */
export function videoId(address: string): string | null {
  const text = address.trim();
  if (!text || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean);
  const id = host === 'youtu.be' ? first
    : host !== 'youtube.com' && host !== 'youtube-nocookie.com' ? ''
    : ['shorts', 'embed', 'live', 'v'].includes(first) ? second : url.searchParams.get('v') ?? '';
  return /^[\w-]{11}$/.test(id) ? id : null;
}

/** Lines without words are dropped, and each ends where the next begins: captions that roll up overlap. */
function tidy(cues: Cue[]): Cue[] {
  const said = cues.map((c) => ({ ...c, text: cleanTranscript(c.text).replace(/\s+/g, ' ') })).filter((c) => letters(c.text) && Number.isFinite(c.from)).sort((a, b) => a.from - b.from);
  return said.map((c, i) => ({ ...c, to: Math.max(c.from, Math.min(Number.isFinite(c.to) ? c.to : c.from + 8, said[i + 1]?.from ?? Infinity)) }));
}

interface Json3 { events?: { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] }[] }
/** Captions as YouTube sends them with fmt=json3. */
export function readCaptions(body: string): Cue[] {
  let data: Json3;
  try {
    data = JSON.parse(body) as Json3;
  } catch {
    return [];
  }
  return tidy((data.events ?? []).map(({ tStartMs = 0, dDurationMs = 0, segs = [] }) => ({ from: tStartMs / 1000, to: (tStartMs + dDurationMs) / 1000, text: segs.map((s) => s.utf8 ?? '').join('') })));
}

const seconds = (time: string) => time.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const RANGE = new RegExp(`(${TIME})\\s*-->\\s*(${TIME})`);
const AT = new RegExp(`^[[(]?(${TIME})[\\])]?(?=\\s|$)`);
/** The times in a subtitle file or in a transcript copied from YouTube. Empty when it has none. */
export function readTimes(text: string): Cue[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  const ranges = lines.some((l) => RANGE.test(l));
  const cues: Cue[] = [];
  lines.forEach((line, i) => {
    const range = RANGE.exec(line);
    if (range) return void cues.push({ from: seconds(range[1] ?? ''), to: seconds(range[2] ?? ''), text: '' });
    const at = ranges ? null : AT.exec(line);
    // A time that goes back is part of what was said.
    if (at && seconds(at[1] ?? '') >= (cues.at(-1)?.from ?? 0)) return void cues.push({ from: seconds(at[1] ?? ''), to: NaN, text: line });
    // The number of the next subtitle.
    if (/^\d+$/.test(line) && RANGE.test(lines[i + 1] ?? '')) return;
    const last = cues.at(-1);
    if (last) last.text += `\n${line}`;
  });
  return cues.length > 1 ? tidy(cues) : [];
}

/** The words of the captions, as a text to read. */
export const cueText = (cues: Cue[]): string => cues.map((c) => c.text).join('\n');

/** A little before and after, so that no word is cut off. */
const BEFORE = 0.4;
const AFTER = 0.6;

/** When a sentence was said. Inside a line of captions, the time is taken from how far into it the sentence begins and ends. */
export function momentOf(cues: Cue[], line: string): { from: number; to: number } | null {
  const wanted = letters(line);
  const flats = cues.map((c) => letters(c.text));
  const start = wanted ? flats.join('').indexOf(wanted) : -1;
  if (start < 0) return null;
  const timeAt = (index: number, end: boolean): number => {
    let before = 0;
    for (const [i, flat] of flats.entries()) {
      const cue = cues[i];
      if (cue && (end ? index <= before + flat.length : index < before + flat.length)) return cue.from + ((index - before) / flat.length) * (cue.to - cue.from);
      before += flat.length;
    }
    return cues.at(-1)?.to ?? 0;
  };
  const from = Math.max(0, timeAt(start, false) - BEFORE);
  return { from, to: Math.max(from + 1.5, timeAt(start + wanted.length, true) + AFTER) };
}
