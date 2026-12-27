// What podcasts send, read into episodes: their feeds, and the texts that come with them.
import type { SourceId } from '../contract';
import { readTimes, type Cue } from './cues';
import { decode, linesOf, plain, type Listed } from './episodes';
import { sentences } from './phrases';
import { tokens } from './words';

export interface ShowItem extends Listed {
  /** What the feed calls it: it stays the same when the title changes. */
  key: string;
  about: string; page: string | null; audio: string; image: string | null;
  /** Where its text is, when the feed says so. */
  script: string | null;
  /** The text itself, when it is in the feed. */
  text: string | null;
}

const secondsOf = (time: string) => Math.round(time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0));
/** From the best to the worst: only the first two have times. */
const TEXTS = ['text/vtt', 'application/x-subrip', 'application/srt', 'text/html'];
const DRIVE = /https:\/\/drive\.google\.com\/file\/d\/([\w-]{20,})/;

/** Html as text: a line for each paragraph. */
export const textOf = (html: string): string => decode(html
  .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, '\n')
  .replace(/<[^>]*>/g, '')).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

/** Simplecast's covers come very large, and in this size too. */
const pictureAt = (url: string) => (url.startsWith('https://') ? url.replace('/3000x3000/', '/640x640/') : null);
const attributeOf = (xml: string, tag: string, name: string) => decode(new RegExp(`<${tag}\\s[^>]*?\\b${name}="([^"]+)"`).exec(xml)?.[1] ?? '');
/** The picture of the podcast itself. */
export const readCover = (xml: string): string | null => pictureAt(attributeOf(xml.replace(/<item>[\s\S]*<\/item>/, ''), 'itunes:image', 'href'));

/** The episodes in a podcast's feed, newest first. */
export function readShow(xml: string, source: SourceId): ShowItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item = '']): ShowItem[] => {
    const raw = (name: string) => (new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? '').trim();
    /** Html is sent as it is, or with its signs written out. */
    const html = (name: string) => { const value = raw(name); return /^<!\[CDATA\[/.test(value) ? value.replace(/^<!\[CDATA\[|\]\]>$/g, '') : decode(value); };
    const attribute = (tag: string, name: string) => attributeOf(item, tag, name);
    const title = plain(html('title'));
    const audio = attribute('enclosure', 'url');
    const seconds = secondsOf(raw('itunes:duration'));
    if (!title || !audio.startsWith('https://') || !(seconds > 0)) return [];
    const files = [...item.matchAll(/<podcast:transcript\s[^>]*>/g)].map(([tag]) => ({ url: decode(/\burl="([^"]+)"/.exec(tag)?.[1] ?? ''), type: /\btype="([^"]+)"/.exec(tag)?.[1] ?? '' }));
    const file = TEXTS.flatMap((type) => files.filter((f) => f.type === type))[0];
    const notes = html('description') || html('content:encoded');
    const drive = DRIVE.exec(notes)?.[1];
    const page = raw('link');
    return [{
      key: plain(html('guid')) || audio, id: '', source, title, seconds, audio, about: aboutOf(source, notes), page: page.startsWith('https://') ? decode(page).split('?')[0] ?? null : null,
      image: pictureAt(attribute('itunes:image', 'href')),
      script: file?.url.startsWith('https://') ? file.url : drive ? `https://drive.google.com/uc?export=download&id=${drive}` : null,
      text: source === 'slowgerman' ? slowGerman([html('content:encoded'), html('description'), html('itunes:summary')]) : null,
    }];
  });
}

/** The first lines of the notes, without links, advertising and the list of chapters. */
function aboutOf(source: SourceId, notes: string): string {
  if (source === 'slowgerman' || source === 'listening') return '';
  const lines = textOf(notes).split('\n').filter((l) => !/🎁|https?:|www\.|fan mail|patreon|transcri(pt|ption)|please support|^\W*\d+:\d\d|@/i.test(l) && l.length > 40);
  const about = (lines[0] ?? '').replace(/^.{0,120}? {3}– {3}|^[^–]{0,120} – (?=\p{Lu})/u, '');
  return about.length > 400 ? `${about.slice(0, 399).replace(/\s+\S*$/, '')}…` : about;
}

/** Slow German puts the whole text in its notes, and after it what it sells. */
function slowGerman(notes: string[]): string | null {
  const texts = notes.map((n) => textOf(n).split(/Text der Episode|Du willst hören, wie|Du möchtest Lernmaterial|Übrigens: Schau gerne|Du möchtest deine Werbung|Für deinen Zugang/)[0]?.trim() ?? '');
  const text = texts.reduce((a, b) => (b.length > a.length ? b : a), '');
  return text.split(/\s+/).length >= FEWEST_WORDS ? text : null;
}
/** Shorter than this, it is a description and not what was said. */
const FEWEST_WORDS = 150;

/** What these shows put in the episodes that are not lessons. */
export const isLesson = ({ title, seconds, script, text }: ShowItem): boolean =>
  seconds >= 100 && seconds <= 75 * 60 && !/\btrailer\b/i.test(title) && Boolean(script ?? text);

/* ---------- Texts ---------- */

/** What a page asks for before or after what was said. */
const ASKS = /https?:\/\/|www\.|\bsupport (my work|the show)\b|soutenez-moi|thanks in advance/i;
/** A text without times, a sentence a line. */
export const readable = (text: string): Cue[] => text.split(/\n+/).filter((l) => !ASKS.test(l)).flatMap((l) => sentences(l.replace(/\s+/g, ' ').replaceAll('*', '').trim())).filter(Boolean).map((t) => ({ from: 0, to: 0, text: t }));

/** Subtitles, with their times. Voices that are only told apart by a number are not named: it says nothing. */
export const heardIn = (body: string): Cue[] => readTimes(body.replace(/^(Speaker|SPEAKER)[ _]\d+: ?/gm, '').replace(/<v (?:Speaker|SPEAKER)[ _]\d+>/g, '')).filter((c) => c.text.trim());

/** A caption can be a whole paragraph: each of its sentences gets its share of the time. */
function apart({ from, to, text }: Cue): Cue[] {
  let at = from;
  return sentences(text).map((said) => {
    const start = at;
    at = Math.min(to, start + ((to - from) * said.length) / text.length);
    return { from: start, to: at, text: said };
  });
}

/** Subtitles, or the page Buzzsprout makes of a transcript. */
export function readScript(body: string): Cue[] {
  const timed = heardIn(body).flatMap(apart);
  return timed.length ? linesOf(timed) : readable(named(textOf(body)));
}

/** A name on a line of its own goes before what that person says. */
function named(text: string): string {
  const lines = text.split('\n');
  const isName = (l: string) => l.length < 40 && /^\p{Lu}[^.!?…:,]*:?$/u.test(l) && lines.filter((o) => o === l).length > 2;
  return lines.reduce<string[]>((all, l) => {
    const last = all.at(-1);
    if (last !== undefined && isName(last)) all[all.length - 1] = `${last.replace(/:$/, '')}: ${l}`;
    else all.push(l);
    return all;
  }, []).filter((l) => !isName(l)).join('\n');
}
/** A line of a printed page ends where the page does, not where the sentence does. */
export const readPrinted = (text: string): Cue[] => readable((text.split(/Get my training and advanced/)[0] ?? '').replace(/^\s*Transcript\s*[-–].*$/m, '').replace(/^\s*\d+\s*$/gm, '').replace(/\s+/g, ' '));

/* ---------- Times for a text that has none ---------- */

/** Puts the times of heard subtitles on the lines of the written text. The text is right word for word, the subtitles are not. Null when they don't belong together. */
export function withTimes(lines: Cue[], heard: Cue[]): Cue[] | null {
  const a = lines.flatMap((l, line) => tokens(l.text).map((word) => ({ word, line })));
  const b = heard.flatMap((c) => { const words = tokens(c.text); return words.map((word, i) => ({ word, from: c.from + (i / words.length) * (c.to - c.from), to: c.from + ((i + 1) / words.length) * (c.to - c.from) })); });
  // The longest run of words that both have, in the same order.
  const width = b.length + 1;
  const left = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      left[i * width + j] = a[i]?.word === b[j]?.word ? (left[(i + 1) * width + j + 1] ?? 0) + 1 : Math.max(left[(i + 1) * width + j] ?? 0, left[i * width + j + 1] ?? 0);
  if ((left[0] ?? 0) < a.length * 0.7) return null;
  const spans = lines.map((): { from: number; to: number } | null => null);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const [x, y] = [a[i], b[j]];
    if (x && y && x.word === y.word) {
      const span = spans[x.line];
      spans[x.line] = { from: span?.from ?? y.from, to: y.to };
      i++; j++;
    } else if ((left[(i + 1) * width + j] ?? 0) >= (left[i * width + j + 1] ?? 0)) i++;
    else j++;
  }
  // A line that was not heard is given the time between its neighbours.
  let end = 0;
  return lines.map(({ text }, i) => {
    const next = spans.slice(i + 1).find((s) => s !== null)?.from ?? end + 5;
    const { from, to } = spans[i] ?? { from: end, to: Math.max(end, next) };
    end = Math.max(end, to);
    return { from, to, text };
  });
}

/* ---------- Parts of a long episode ---------- */

export interface Portion { from: number; to: number; /** The line it begins with. */ line: number }
const LONG = 12 * 60;
const PART = 6 * 60;
/** A long episode in parts of about six minutes, each beginning with a sentence. Without times, the place in the text is worked out from how much is said until there. */
export function portionsOf(seconds: number, lines: Cue[] | null): Portion[] {
  if (seconds <= LONG || !lines?.length) return [];
  const count = Math.round(seconds / PART);
  const timed = lines.some((l) => l.to > 0);
  const length = lines.map((l) => l.text.length);
  const all = length.reduce((x, y) => x + y, 0);
  let before = 0;
  const starts = lines.map((l, i) => { const at = timed ? l.from : (before / all) * seconds; before += length[i] ?? 0; return at; });
  const cuts = Array.from({ length: count }, (_, i) => {
    if (i === 0) return { from: 0, line: 0 };
    const wanted = (i * seconds) / count;
    const line = starts.reduce((best, at, k) => (Math.abs(at - wanted) < Math.abs((starts[best] ?? 0) - wanted) ? k : best), 0);
    return { from: starts[line] ?? 0, line };
  }).filter((c, i, list) => i === 0 || c.line > (list[i - 1]?.line ?? 0));
  return cuts.map((c, i) => ({ ...c, to: cuts[i + 1]?.from ?? seconds }));
}
