import { MAX_TEXT } from './contract';
import { cueText, readCaptions, type Cue } from './core/cues';
import { AppError } from './core/errors';
import { LEARNING_INFO, type Learning } from './languages';

export interface Captions { id: string; title: string; cues: Cue[]; /** Whether the end was left out, because the video is long. */ cut: boolean }

// What YouTube's own apps ask. It is not a published service, so it can change or refuse: the page then asks for a pasted transcript.
const PLAYER = 'https://youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false';
const CLIENT = { clientName: 'ANDROID', clientVersion: '20.10.38', hl: 'en' };
const TIMEOUT = 15_000;

interface Track { baseUrl?: string; languageCode?: string; kind?: string }
interface Player {
  playabilityStatus?: { status?: string; reason?: string };
  videoDetails?: { title?: string };
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: Track[] } };
}

const refused = () => new AppError('unavailable', 'YouTube didn’t give the captions of this video.', 'other');

/** The captions written by a person are better than the automatic ones. */
export function chooseTrack(tracks: Track[], learning: Learning): Track | undefined {
  const mine = tracks.filter((t) => t.languageCode?.split('-')[0] === learning);
  return mine.find((t) => t.kind !== 'asr') ?? mine[0];
}

/** Gets the captions of a video in the language being learned. */
export async function fetchCaptions(id: string, learning: Learning, get: typeof fetch = fetch): Promise<Captions> {
  const ask = async (url: string, init: RequestInit = {}) => {
    const response = await get(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
      .catch(() => { throw new AppError('unavailable', 'YouTube couldn’t be reached. Check your connection and try again.', 'offline'); });
    if (!response.ok) throw refused();
    return response.text();
  };
  const reply = await ask(PLAYER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ context: { client: CLIENT }, videoId: id }) });
  let player: Player;
  try {
    player = JSON.parse(reply) as Player;
  } catch {
    throw refused();
  }
  const { status } = player.playabilityStatus ?? {};
  if (status === 'ERROR') throw new AppError('not_found', 'This video isn’t there, or it is private. Check the link.');
  const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  if (status !== 'OK' && !tracks.length) throw refused();
  const track = chooseTrack(tracks, learning);
  if (!track?.baseUrl) throw new AppError('not_found', `This video has no captions in ${LEARNING_INFO[learning].name}. Choose another one.`);
  const url = new URL(track.baseUrl, 'https://www.youtube.com');
  if (url.protocol !== 'https:' || !/(^|\.)youtube\.com$/.test(url.hostname)) throw refused();
  url.searchParams.set('fmt', 'json3');
  const all = readCaptions(await ask(url.href));
  if (!all.length) throw refused();
  let length = 0;
  const cues = all.filter((c) => (length += c.text.length + 1) <= MAX_TEXT);
  return { id, title: player.videoDetails?.title?.trim() || 'YouTube video', cues, cut: cues.length < all.length };
}

/** Whether these captions belong to this text: it may have been replaced by another one. */
export function belongs(cues: Cue[], text: string): boolean {
  const words = new Set(text.toLowerCase().split(/\s+/));
  const said = cueText(cues).toLowerCase().split(/\s+/);
  return said.filter((w) => words.has(w)).length > said.length / 2;
}
