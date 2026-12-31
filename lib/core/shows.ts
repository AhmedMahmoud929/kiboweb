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
  /** The text with each line's English beside it. */
  pairs: Cue[] | null;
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
      text: source === 'slowgerman' ? slowGerman([html('content:encoded'), html('description'), html('itunes:summary')]) : source === 'haberler' ? simpleNews(title, notes) : null,
      pairs: source === 'fluent' ? pairsIn(notes) : null,
    }];
  });
}

/** The first lines of the notes, without links, advertising and the list of chapters. */
function aboutOf(source: SourceId, notes: string): string {
  if (source === 'slowgerman' || source === 'listening') return '';
  if (source === 'fluent') return '';
  // The title is only the date; the first headline is under it.
  if (source === 'haberler') return simpleNews('', notes)?.split('\n').find((l) => !TODAY.test(l)) ?? '';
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
/** Fluent Fiction writes each sentence of its story, and the English under it. */
function pairsIn(notes: string): Cue[] | null {
  const lines = textOf(notes).split('\n');
  const pairs = lines.flatMap((l, i): Cue[] => { const [text, english] = [/^Tr: (.+)/.exec(l)?.[1], /^En: (.+)/.exec(lines[i + 1] ?? '')?.[1]]; return text && english ? [{ from: 0, to: 0, text, english }] : []; });
  return pairs.length ? pairs : null;
}

/** "Soruşturma: Investigation". */
const WORD_OF_DAY = /^[^:.!?]{2,40}: [^.!?]{2,60}$/;
const TODAY = /^Bugün \d{1,2} \p{L}+ \d{4}/u;
/** The news stand between the words of the day, which are not read out in Turkish alone, and an offer. The episodes for subscribers are not ours to show. */
function simpleNews(title: string, notes: string): string | null {
  const lines = textOf(notes).split('\n');
  const from = lines.findIndex((l) => TODAY.test(l));
  if (from < 0 || /premium/i.test(title)) return null;
  const to = lines.findIndex((l) => /^To hear the rest/i.test(l));
  return lines.slice(from, to < 0 ? undefined : to).filter((l) => /\p{L}/u.test(l) && !WORD_OF_DAY.test(l) && !/subscrib|\bpodcast\b|Simple Turkish/i.test(l)).join('\n');
}
/** Shorter than this, it is a description and not what was said. */
const FEWEST_WORDS = 150;

/** What these shows put in the episodes that are not lessons. */
export const isLesson = ({ source, title, seconds, script, text, pairs }: ShowItem): boolean =>
  seconds >= 100 && seconds <= 75 * 60 && !/\btrailer\b/i.test(title) && Boolean(pairs ?? (source === 'fluent' || source === 'haberler' ? text : script ?? text));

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

/** When each line was said, from the words that the subtitles have too, and which part of its words that is. */
function spansOf(lines: Pick<Cue, 'text'>[], heard: Cue[]): { spans: ({ from: number; to: number; share: number } | null)[]; share: number } {
  const a = lines.flatMap((l, line) => tokens(l.text).map((word) => ({ word, line })));
  const b = heard.flatMap((c) => { const words = tokens(c.text); return words.map((word, i) => ({ word, from: c.from + (i / words.length) * (c.to - c.from), to: c.from + ((i + 1) / words.length) * (c.to - c.from) })); });
  // The longest run of words that both have, in the same order.
  const width = b.length + 1;
  const left = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      left[i * width + j] = a[i]?.word === b[j]?.word ? (left[(i + 1) * width + j + 1] ?? 0) + 1 : Math.max(left[(i + 1) * width + j] ?? 0, left[i * width + j + 1] ?? 0);
  const size = lines.map((_, i) => a.filter((w) => w.line === i).length);
  const spans = lines.map((): { from: number; to: number; share: number } | null => null);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const [x, y] = [a[i], b[j]];
    if (x && y && x.word === y.word) {
      const span = spans[x.line];
      spans[x.line] = { from: span?.from ?? y.from, to: y.to, share: (span?.share ?? 0) + 1 / (size[x.line] ?? 1) };
      i++; j++;
    } else if ((left[(i + 1) * width + j] ?? 0) >= (left[i * width + j + 1] ?? 0)) i++;
    else j++;
  }
  return { spans, share: a.length ? (left[0] ?? 0) / a.length : 0 };
}

/** Puts the times of heard subtitles on the lines of the written text. The text is right word for word, the subtitles are not. Null when they don't belong together. */
export function withTimes(lines: Cue[], heard: Cue[]): Cue[] | null {
  const { spans, share } = spansOf(lines, heard);
  if (share < 0.7) return null;
  // A line that was not heard is given the time between its neighbours.
  let end = 0;
  return lines.map(({ text }, i) => {
    const next = spans.slice(i + 1).find((s) => s !== null)?.from ?? end + 5;
    const { from, to } = spans[i] ?? { from: end, to: Math.max(end, next) };
    end = Math.max(end, to);
    return { from, to, text };
  });
}

/** Seconds for a letter, in English and in the slower voice of the language that is learned. */
const QUICKLY = 0.07;
const SLOWLY = 0.14;
/** The sentences of a caption. What the machine did not understand it leaves out, but not its time: when the caption lasts too long for its English, the rest was said between the sentences. */
function heardApart({ from, to, text }: Cue, isEnglish: (c: Cue) => boolean): Cue[] {
  const said = sentences(text).map((t) => { const english = isEnglish({ from, to, text: t }); return { text: t, english, takes: t.length * (english ? QUICKLY : SLOWLY) }; });
  const all = said.reduce((sum, s) => sum + s.takes, 0);
  const spare = Math.max(0, to - from - all);
  const others = said.filter((s) => !s.english).length;
  const pace = Math.min(1, (to - from) / all);
  let at = from;
  return said.map((s, i) => {
    if (others === 0 && i > 0) at += spare / (said.length - 1);
    const start = at;
    at += s.takes * pace + (s.english ? 0 : spare / others);
    return { from: start, to: at, text: s.text };
  });
}

/** Where the second telling begins, when nobody says so: the first one takes about this long, after the greeting and the advertising. */
const AGAIN = 280;
/** For a story told twice, the second time with English after each sentence. A machine hears the English well and the rest only sometimes, so a sentence that it missed is what was said between the English of the one before and its own. Null when that can't be found. */
export function withTimesBetween(lines: Cue[], heard: Cue[]): Cue[] | null {
  const again = heard.findIndex((c) => c.from > AGAIN / 2 && /\banother (listen|lesson)\b/i.test(c.text));
  const start = again < 0 ? AGAIN : heard[again]!.from;
  const end = heard.find((c) => c.from > start && /\bvocabulary words\b/i.test(c.text))?.from ?? Infinity;
  const words = new Set(lines.flatMap((l) => tokens(l.english ?? '')));
  /** Names are in both languages, so a Turkish sentence with one would be taken for the English of it. */
  const isEnglish = (c: Cue) => { const all = tokens(c.text); return all.filter((w) => words.has(w)).length > all.length / 2; };
  const second = heard.filter((c) => c.from >= start && c.from < end).flatMap((c) => heardApart(c, isEnglish));
  const english = withTimes(lines.map((l) => ({ ...l, text: l.english ?? '' })), second.filter(isEnglish));
  const { spans: itself } = spansOf(lines, second.filter((c) => !isEnglish(c)));
  if (!english) return null;
  let before = Math.max(start, (english[0]?.from ?? 0) - 10);
  let last = start;
  return lines.map(({ text }, i) => {
    const { from, to } = english[i] ?? { from: before, to: before };
    const own = itself[i];
    const right = own && own.share >= 0.6 && own.from >= last - 1 ? own : null;
    // Too short to have been said: the machine lost it, and it is somewhere before its English.
    const begin = Math.max(last, right ? right.from - 0.2 : Math.min(before, from - text.length * SLOWLY * 0.7));
    const line = { from: begin, to: Math.max(begin + 0.5, right ? right.to + 0.2 : from), text };
    last = line.to;
    before = Math.max(line.to, to);
    return line;
  });
}

/* ---------- Parts of a long episode ---------- */

export interface Portion { from: number; to: number; /** The line it begins with. */ line: number }
const LONG = 12 * 60;
const PART = 6 * 60;
const LATE = 2 * 60;
/** A long episode in parts of about six minutes, each beginning with a sentence. Without times, the place in the text is worked out from how much is said until there. */
export function portionsOf(seconds: number, lines: Cue[] | null): Portion[] {
  if (seconds <= LONG || !lines?.length) return [];
  const timed = lines.some((l) => l.to > 0);
  // Only what is read along counts, when it begins late: before it there is nothing to rest from.
  const late = timed && (lines[0]?.from ?? 0) > LATE;
  const [first, last] = late ? [lines[0]?.from ?? 0, lines.at(-1)?.to ?? seconds] : [0, seconds];
  if (late && last - first <= LONG) return [];
  const count = Math.round((last - first) / PART);
  const length = lines.map((l) => l.text.length);
  const all = length.reduce((x, y) => x + y, 0);
  let before = 0;
  const starts = lines.map((l, i) => { const at = timed ? l.from : (before / all) * seconds; before += length[i] ?? 0; return at; });
  const cuts = Array.from({ length: count }, (_, i) => {
    if (i === 0) return { from: 0, line: 0 };
    const wanted = first + (i * (last - first)) / count;
    const line = starts.reduce((best, at, k) => (Math.abs(at - wanted) < Math.abs((starts[best] ?? 0) - wanted) ? k : best), 0);
    return { from: starts[line] ?? 0, line };
  }).filter((c, i, list) => i === 0 || c.line > (list[i - 1]?.line ?? 0));
  return cuts.map((c, i) => ({ ...c, to: cuts[i + 1]?.from ?? seconds }));
}
