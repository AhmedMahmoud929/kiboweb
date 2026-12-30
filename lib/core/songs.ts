// Songs in the Studio: their lyrics with times, and which lyrics belong to a recording.
import type { Lyrics } from '../contract';
import { type Cue } from './cues';
import { bareTitle, firstArtist, plain } from './covers';
import { linesOfText } from './episodes';

const STAMP = /\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g;
/** A line without an end, before a long silence, is not said for longer than this. */
const LONGEST = 10;
const secondsOf = (minutes = '0', seconds = '0') => Number(minutes) * 60 + Number(seconds.replace(':', '.'));
/** Lines that only say who sings, or that nobody does. */
const clean = (text: string) => text.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, ' ').replaceAll('*', '').replace(/\s+/g, ' ').trim();
const isSaid = (text: string) => /[\p{L}\p{N}]/u.test(text) && !/^[[(][^\])]*[\])]$/.test(text);

/** Lyrics in the LRC form. An empty line ends the one before it. Null when there are no times in the text. */
export function readLrc(text: string): Cue[] | null {
  const shift = Number(/^\[offset:\s*([+-]?\d+)\s*\]/im.exec(text)?.[1] ?? 0) / 1000;
  const marks = text.split(/\r?\n/).flatMap((line) => {
    const said = clean(line.replace(STAMP, ''));
    return [...line.matchAll(STAMP)].map(([, m, s]) => ({ from: Math.max(0, secondsOf(m, s) - shift), text: said }));
  }).sort((a, b) => a.from - b.from);
  if (marks.length < 2) return null;
  return marks.flatMap(({ from, text: said }, i) => (isSaid(said) ? [{ from, to: Math.min(from + LONGEST, Math.max(from + 0.3, marks[i + 1]?.from ?? Infinity)), text: said }] : []));
}

/** Lyrics as they are kept: with times when the text has them. */
export const linesOfLyrics = (text: string): Cue[] => readLrc(text) ?? linesOfText(text).filter((l) => isSaid(l.text));

/** The number in a link to lyrics on lrclib.net, such as https://lrclib.net/tracks/123. */
export const lyricsId = (text: string): number | null => Number(/^\s*(?:https?:\/\/)?(?:www\.)?lrclib\.net\/(?:tracks|api\/get)\/(\d{1,12})\/?\s*$/i.exec(text)?.[1] ?? 0) || null;

/** Seconds two versions of one recording may differ by. */
export const SAME = 3;
/** Whether lyrics follow a recording of this length. */
export const fits = (l: Lyrics, seconds: number | null) => l.timed && (seconds === null || Math.abs(l.seconds - seconds) <= SAME);
/** Those of this recording first: with times, and as long as it is. */
export function rankLyrics(found: Lyrics[], seconds: number | null): Lyrics[] {
  const away = (l: Lyrics) => (seconds === null ? 0 : Math.abs(l.seconds - seconds));
  const score = (l: Lyrics) => (l.timed ? 0 : 1000) + Math.min(500, Math.max(0, away(l) - 1));
  // Sorted first, so that of two with the same words the closer one stays.
  return [...found].sort((a, b) => score(a) - score(b)).filter((l, i, all) => all.findIndex((o) => o.text === l.text) === i);
}

/** "03 - Artist - Title (Official Audio).mp3" as a title and an artist. */
export function nameOfFile(file: string): { title: string; artist: string } {
  const name = file.replace(/\.[a-z0-9]{2,5}$/i, '').replaceAll('_', ' ')
    .replace(/\s*[([](?:official|lyrics?|audio|video|hd|hq|explicit|remaster(?:ed)?|visuali[sz]er|music video|\d{2,3} ?k(?:bps)?)[^)\]]*[)\]]/gi, '').replace(/^\d{1,3}\s*[-.]\s*/, '').replace(/\s+/g, ' ').trim();
  // "Artist - Title Lyrics", as videos are often called.
  const [first = '', ...rest] = name.split(/\s+[-–—]\s+/).map((part) => part.replace(/(?<=\S)\s+(?:with\s+)?(?:lyrics?(?:\s+video)?|official\s+(?:(?:music|lyrics?)\s+)?(?:video|audio))$/i, ''));
  return rest.length ? { artist: first, title: rest.join(' - ') } : { artist: '', title: first };
}

/** "Title - Artist" is read the wrong way round. The lyrics that were found under it tell which is which. */
export function rightWay<T extends { title: string; artist: string }>(named: T, found: Pick<Lyrics, 'title' | 'artist'> | null | undefined): Pick<T, 'title' | 'artist'> {
  const { title, artist } = named;
  const same = (a: string, b: string) => a !== '' && plain(a) === plain(b);
  const swapped = found && same(bareTitle(artist), bareTitle(found.title)) && same(firstArtist(title), firstArtist(found.artist)) && !same(bareTitle(title), bareTitle(found.title));
  return swapped ? { title: artist, artist: title } : { title, artist };
}

/** What the title of a video says about its song. The channel is the singer when the title names none. */
export function nameOfVideo(title: string, channel: string): { title: string; artist: string } {
  const named = nameOfFile(`${title.replaceAll('|', ' ')}.mp4`);
  return { title: named.title || title.trim(), artist: named.artist || channel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/, '').trim() };
}

/** The same lines at another time: a video often begins later than the recording. */
export const shifted = (lines: Cue[], by: number): Cue[] => (by ? lines.map((l) => (l.to > 0 ? { ...l, from: Math.max(0, l.from + by), to: Math.max(0.1, l.to + by) } : l)) : lines);
