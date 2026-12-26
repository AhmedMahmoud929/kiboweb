// Where the library gets its lists and texts. None of these is a published service, so each can change or refuse.
import type { Episode, SourceId } from './contract';
import type { Cue } from './core/cues';
import { AppError } from './core/errors';
import { isEpisode, linesOf, linesOfText, readFeed, readPage, readPlaylist, readTed, tedNames, type FeedItem, type Listed } from './core/episodes';
import { fetchCaptions } from './youtube';

const BROWSE = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const CLIENT = { clientName: 'WEB', clientVersion: '2.20261220.01.00', hl: 'en' };
/** The BBC's own playlist of the programme, and everything TED-Ed put up. */
const PLAYLIST: Record<SourceId, string> = { bbc: 'PLcetZ6gSk96-FECmH9l7Vlx5VDigvgZpt', teded: 'UUsooa4yRKGN_zEE8iknghZA' };
const FEED = 'https://podcasts.files.bbci.co.uk/p02pc9tn.rss';
const TED = 'https://www.ted.com/graphql';
const TIMEOUT = 20_000;
/** The BBC's feed is refused to a client that gives no browser's name. */
const BROWSER = { 'user-agent': 'Mozilla/5.0' };
/** A playlist brings a hundred videos a page. */
const MOST_PAGES = 40;

export type Get = typeof fetch;

async function read(get: Get, url: string, init: RequestInit = {}): Promise<string> {
  const response = await get(url, { ...init, headers: { ...BROWSER, ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(TIMEOUT) })
    .catch(() => { throw new AppError('unavailable', 'The internet couldn’t be reached. Check your connection and try again.', 'offline'); });
  if (!response.ok) throw new AppError('unavailable', `${new URL(url).hostname} answered ${response.status}`, 'other');
  return response.text();
}
async function post(get: Get, url: string, body: unknown): Promise<unknown> {
  const reply = await read(get, url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    return JSON.parse(reply);
  } catch {
    throw new AppError('unavailable', `${new URL(url).hostname} sent something else`, 'other');
  }
}

/** The episodes of a source, newest first, a page at a time. */
export async function* fetchList(source: SourceId, get: Get = fetch): AsyncGenerator<Listed[]> {
  const seen = new Set<string>();
  const asked = new Set<string>();
  const queue: Record<string, string>[] = [{ browseId: `VL${PLAYLIST[source]}` }];
  for (let page = 0; queue.length && page < MOST_PAGES; page++) {
    const { videos, next } = readPlaylist(await post(get, BROWSE, { context: { client: CLIENT }, ...queue.shift() }), source);
    const fresh = videos.filter((v) => !seen.has(v.id));
    fresh.forEach((v) => seen.add(v.id));
    // A token that brought nothing new was for another box of the page.
    if (!fresh.length) continue;
    for (const continuation of next) if (!asked.has(continuation)) { asked.add(continuation); queue.push({ continuation }); }
    yield fresh.filter(isEpisode);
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

/** What is said in an episode. The first source that has it wins; when none has, the last reason is thrown. */
export async function fetchLines({ id, source, title, page }: Pick<Episode, 'id' | 'source' | 'title' | 'page'>, get: Get = fetch): Promise<Cue[]> {
  const captions = async () => linesOf((await fetchCaptions(id, 'en', get)).cues);
  // The transcript on the page has no times, so it comes after the captions.
  const ways = source === 'teded' ? [() => fromTed(title, get), captions]
    : [captions, ...(page ? [async () => linesOfText(readPage(await read(get, page)))] : [])];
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
