// Where the library gets its lists and texts. None of these is a published service, so each can change or refuse.
import { createHash } from 'node:crypto';
import type { Episode, SourceId } from './contract';
import type { Cue } from './core/cues';
import { AppError } from './core/errors';
import { isEpisode, linesOf, linesOfText, readFeed, readPage, readPlaylist, readTed, nameOf, tedNames, type FeedItem, type Listed } from './core/episodes';
import { heardIn, isLesson, readCover, readPrinted, readScript, readShow, readable, withTimes, withTimesBetween } from './core/shows';
import { photoOf } from './core/pictures';
import { SHOW_VIDEOS } from './core/series';
import { SOURCE_INFO } from './core/sources';
import { matchVideos } from './core/thumbs';
import type { Found } from './episode-store';
import { fetchCaptions } from './youtube';

const BROWSE = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const CLIENT = { clientName: 'WEB', clientVersion: '2.20261220.01.00' };
/** The BBC's own playlist of the programme, and everything TED-Ed put up. */
const PLAYLIST: Partial<Record<SourceId, string>> = { bbc: 'PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt', teded: 'UUsooa4yRKGN_zEE8iknghZA' };
/** The podcasts, each by the feed its makers publish for players like this one. */
const SHOWS: Partial<Record<SourceId, string>> = {
  listening: 'https://feeds.simplecast.com/obaHfEr1',
  slowgerman: 'https://feed.slowgerman.com/feed/mp3',
  immer: 'https://rss.buzzsprout.com/2620738.rss',
  sprechen: 'https://deutschsprechenundverstehen.podigee.io/feed/mp3',
  escargot: 'https://rss.buzzsprout.com/2374277.rss',
  coach: 'https://rss.buzzsprout.com/2381323.rss',
  coachplus: 'https://rss.buzzsprout.com/2531655.rss',
  principiante: 'https://rss.buzzsprout.com/2632944.rss',
  onair: 'https://rss.buzzsprout.com/1985114.rss',
  fluent: 'https://www.spreaker.com/show/5818694/episodes/feed',
  haberler: 'https://anchor.fm/s/4e665af0/podcast/rss',
};
/** What the makers of a podcast put on YouTube, where an episode has a picture of its own. The feeds send little more than their cover. */
const CHANNEL: Partial<Record<SourceId, string>> = {
  listening: 'UUdEPvAKHIY0bXJqW71mIANg',
  slowgerman: 'UUXntXBt2YKBO1xDni0EgjXA',
  sprechen: 'UUA3gSLdR0rWjvj7UcFWaGlQ',
  coach: 'UUs6j7INyHM8r4N-eHenbkBQ',
  coachplus: 'UUoRm3YO7ET6E7zCzzEw3csA',
};
const FEED = 'https://podcasts.files.bbci.co.uk/p02pc9tn.rss';
const TED = 'https://www.ted.com/graphql';
const TIMEOUT = 20_000;
/** The BBC's feed is refused to a client that gives no browser's name. */
const BROWSER = { 'user-agent': 'Mozilla/5.0' };
/** A playlist brings a hundred videos a page. */
const MOST_PAGES = 40;

export type Get = typeof fetch;

async function ask(get: Get, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await get(url, { ...init, headers: { ...BROWSER, ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(TIMEOUT) })
    .catch(() => { throw new AppError('unavailable', 'The internet couldn’t be reached. Check your connection and try again.', 'offline'); });
  if (!response.ok) throw new AppError('unavailable', `${new URL(url).hostname} answered ${response.status}`, 'other');
  return response;
}
const read = async (get: Get, url: string, init?: RequestInit) => (await ask(get, url, init)).text();
async function post(get: Get, url: string, body: unknown): Promise<unknown> {
  const reply = await read(get, url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    return JSON.parse(reply);
  } catch {
    throw new AppError('unavailable', `${new URL(url).hostname} sent something else`, 'other');
  }
}

/** The episodes of a source, newest first, a page at a time. */
export async function* fetchList(source: SourceId, get: Get = fetch): AsyncGenerator<Found[]> {
  if (source === 'shows') {
    yield SHOW_VIDEOS.map((video) => ({ id: video.id, source, title: video.title, seconds: video.seconds, about: video.about, page: video.page, series: video.series }));
    return;
  }
  const show = SHOWS[source];
  if (show) {
    const xml = await read(get, show);
    const cover = readCover(xml);
    return yield readShow(xml, source).filter(isLesson).map((item) => ({
      ...item, cover, id: `${source}-${createHash('sha1').update(item.key).digest('hex').slice(0, 16)}`, lines: item.pairs ?? (item.text === null ? null : readable(item.text)),
    }));
  }
  for await (const videos of fetchVideos(PLAYLIST[source] ?? '', source, get)) yield videos.filter(isEpisode);
}

/** The pictures of a podcast's episodes that are on YouTube too. */
export async function fetchPictures(source: SourceId, episodes: Found[], get: Get = fetch): Promise<{ id: string; image: string }[]> {
  const channel = CHANNEL[source];
  if (!channel) return [];
  const videos: Listed[] = [];
  for await (const page of fetchVideos(channel, source, get)) videos.push(...page);
  const found = matchVideos(episodes.map((e) => ({ title: nameOf(e).name, seconds: e.seconds })), videos);
  return episodes.flatMap(({ id }, i) => { const video = videos[found[i] ?? -1]; return video ? [{ id, image: photoOf(video.id) }] : []; });
}

async function* fetchVideos(playlist: string, source: SourceId, get: Get): AsyncGenerator<Listed[]> {
  // In another language than its own, YouTube translates the titles.
  const client = { ...CLIENT, hl: SOURCE_INFO[source].learning };
  const seen = new Set<string>();
  const asked = new Set<string>();
  const queue: Record<string, string>[] = [{ browseId: `VL${playlist}` }];
  for (let page = 0; queue.length && page < MOST_PAGES; page++) {
    const { videos, next } = readPlaylist(await post(get, BROWSE, { context: { client }, ...queue.shift() }), source);
    const fresh = videos.filter((v) => !seen.has(v.id));
    fresh.forEach((v) => seen.add(v.id));
    // A token that brought nothing new was for another box of the page.
    if (!fresh.length) continue;
    for (const continuation of next) if (!asked.has(continuation)) { asked.add(continuation); queue.push({ continuation }); }
    yield fresh;
  }
}

export const fetchFeed = async (get: Get = fetch): Promise<FeedItem[]> => readFeed(await read(get, FEED));

const FEWEST_LINES = 8;
const TRANSCRIPT = 'query($id:ID!){translation(videoId:$id,language:"en"){paragraphs{cues{text time}}}}';
async function fromTed(title: string, get: Get): Promise<Cue[]> {
  for (const id of tedNames(title)) {
    const lines = linesOf(readTed(await post(get, TED, { query: TRANSCRIPT, variables: { id } })));
    if (lines.length >= FEWEST_LINES) return lines;
  }
  return [];
}

/** The text that a podcast's makers publish: next to the sound or as a document. */
async function fromShow({ source, script, lines }: Pick<Episode, 'source' | 'script' | 'lines'>, get: Get): Promise<Cue[]> {
  if (script === null) return [];
  if (source === 'listening') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const bytes = new Uint8Array(await (await ask(get, script)).arrayBuffer());
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true }).catch(() => { throw new AppError('unavailable', 'The transcript of this episode couldn’t be read.', 'other'); });
    return readPrinted(text);
  }
  const body = await read(get, script);
  // What its author wrote is better than what a machine heard.
  if (lines) return (source === 'fluent' ? withTimesBetween : withTimes)(lines, heardIn(body)) ?? lines;
  return readScript(body);
}

/**
 * What is said in an episode. The first source that has it wins; when none has, the last reason is thrown.
 * `outside` fetches the addresses kept with the episode: on a server a copy that was brought back can hold any address.
 */
export async function fetchLines({ id, source, title, page, audio, script, lines: has }: Pick<Episode, 'id' | 'source' | 'title' | 'page' | 'audio' | 'script' | 'lines'>, get: Get = fetch, outside: Get = get): Promise<Cue[]> {
  if (audio) {
    const lines = await fromShow({ source, script, lines: has }, outside);
    if (lines.length < FEWEST_LINES) throw new AppError('unavailable', 'This episode has no text to read along.', 'other');
    return lines;
  }
  const captions = async () => linesOf((await fetchCaptions(id, 'en', get)).cues);
  // The transcript on the page has no times, so it comes after the captions.
  const ways = source === 'teded' ? [() => fromTed(title, get), captions]
    : [captions, ...(page ? [async () => linesOfText(readPage(await read(outside, page)))] : [])];
  let reason: unknown = null;
  for (const way of ways) {
    try {
      const lines = await way();
      if (lines.length >= FEWEST_LINES) return lines;
    } catch (error) {
      reason = error;
    }
  }
  throw reason ?? new AppError('unavailable', 'This episode has no text to read along.', 'other');
}
