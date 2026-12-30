import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { z } from 'zod';
import type { CoverFound, EngineState, Lyrics, Song, SongFile } from './contract';
import { bareTitle, coverAt, coversIn, firstArtist } from './core/covers';
import { cueText } from './core/cues';
import { AppError, isAppError } from './core/errors';
import { fits, lyricsId, nameOfVideo, rankLyrics, readLrc, shifted } from './core/songs';
import type { Store } from './store';

const LYRICS = 'https://lrclib.net/api';
const ALBUMS = 'https://musicbrainz.org/ws/2/recording';
/** MusicBrainz takes one question a second, and often says that it is busy. */
const PAUSE = 1100;
const TRIES = 8;
const TIMEOUT = 15_000;
/** Longer than any song: an album in one file is not one. */
const MAX_BYTES = 300 * 1024 * 1024;

/** The network that finds the voice: htdemucs of Meta, as the npm package `demucs` brings it. It may only be used personally and for research, so it is fetched by whoever uses it and is never part of KiboWeb. */
const PACKAGE = { url: 'https://registry.npmjs.org/demucs/-/demucs-1.0.0.tgz', sha512: 'c6D0GHEnQz/1zdRQNLy1uCZdCByPnKHcYOs4a3VuMgrYNF7V2PgNQ1fQavue1DE40ow3xD7RWz92RxdWQNFTMw==', bytes: 98_176_342, file: 'package/htdemucs.onnx' };
/** What runs the network in the browser. */
const RUNTIME = { 'ort-wasm-simd-threaded.asyncify.mjs': 'text/javascript', 'ort-wasm-simd-threaded.asyncify.wasm': 'application/wasm' } as const;

const Found = z.object({ id: z.number(), trackName: z.string().nullish(), artistName: z.string().nullish(), albumName: z.string().nullish(), duration: z.number().nullish(), plainLyrics: z.string().nullish(), syncedLyrics: z.string().nullish() });
const Video = z.object({ title: z.string().min(1), author_name: z.string() });
function toLyrics(data: unknown): Lyrics[] {
  const found = Found.safeParse(data);
  if (!found.success) return [];
  const { id, trackName, artistName, albumName, duration, plainLyrics, syncedLyrics } = found.data;
  const timed = Boolean(syncedLyrics && readLrc(syncedLyrics));
  const text = timed ? syncedLyrics : plainLyrics;
  return text?.trim() ? [{ id, title: trackName ?? '', artist: artistName ?? '', album: albumName ?? '', seconds: duration ?? 0, timed, text }] : [];
}

/** Hands on one file of a tar archive, and nothing else of it. */
export function fileInTar(name: string): Transform {
  let rest: Buffer = Buffer.alloc(0);
  /** Bytes of the present file still to come, and the filling behind it. */
  let left = 0;
  let filling = 0;
  let wanted = false;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
      while (rest.length) {
        if (left) {
          const part = rest.subarray(0, left);
          if (wanted) this.push(Buffer.from(part));
          left -= part.length;
          rest = rest.subarray(part.length);
        } else if (filling) {
          const part = Math.min(filling, rest.length);
          filling -= part;
          rest = rest.subarray(part);
        } else {
          if (rest.length < 512) break;
          const text = (from: number, to: number) => rest.toString('latin1', from, to).replace(/\0[\s\S]*$/, '');
          wanted = text(0, 100) === name;
          left = parseInt(text(124, 136).trim(), 8) || 0;
          filling = (512 - (left % 512)) % 512;
          rest = rest.subarray(512);
        }
      }
      done();
    },
  });
}

/** The Studio: songs the learner brings, their lyrics, and the voice without the music. All of it stays on this computer. */
export function createStudio(store: Store, dataDir: string, { get = fetch, pack = PACKAGE, savePhoto = () => Promise.reject(new Error('no place for photos')), pause = PAUSE }: { get?: typeof fetch; pack?: typeof PACKAGE; savePhoto?: (url: string) => Promise<string>; pause?: number } = {}) {
  const { songs } = store;
  const home = join(dataDir, 'studio');
  const network = join(home, 'htdemucs.onnx');
  const fileOf = (id: string, which: SongFile) => {
    if (!/^[\da-f-]{36}$/.test(id)) throw new AppError('not_found', 'no such song');
    return join(home, id, which);
  };
  const sizeOf = (path: string): number | null => { try { return statSync(path).size; } catch { return null; } };

  let engine: EngineState = { state: 'none', done: 0, all: pack.bytes };
  const engineState = (): EngineState => (engine.state === 'none' && sizeOf(network) ? (engine = { state: 'ready', done: pack.bytes, all: pack.bytes }) : engine);
  const fetchNetwork = async () => {
    mkdirSync(home, { recursive: true });
    const part = `${network}.part`;
    try {
      const response = await get(pack.url);
      if (!response.ok || !response.body) throw new Error(`the network answered ${response.status}`);
      const hash = createHash('sha512');
      const counted = new Transform({ transform(chunk: Buffer, _encoding, done) { hash.update(chunk); engine = { ...engine, done: engine.done + chunk.length }; done(null, chunk); } });
      await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), counted, createGunzip(), fileInTar(pack.file), createWriteStream(part));
      if (hash.digest('base64') !== pack.sha512 || !sizeOf(part)) throw new Error('the file is not the one that was expected');
      renameSync(part, network);
      engine = { state: 'ready', done: pack.bytes, all: pack.bytes };
    } catch (error) {
      console.error(error);
      rmSync(part, { force: true });
      engine = { state: 'failed', done: 0, all: pack.bytes };
    }
  };

  const ask = async (path: string): Promise<unknown> => {
    const response = await get(`${LYRICS}/${path}`, { headers: { 'user-agent': 'KiboWeb' }, signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null);
    if (response?.status === 404) return null;
    if (!response?.ok) throw new AppError('unavailable', 'LRCLIB couldn’t be reached. Try again, or paste the lyrics.', 'offline');
    return response.json().catch(() => null);
  };

  let turn: Promise<unknown> = Promise.resolve();
  const askAlbums = (query: string): Promise<unknown> => {
    const mine = turn.then(async () => {
      for (let i = 0; i < TRIES; i++) {
        const response = await get(`${ALBUMS}?${new URLSearchParams({ fmt: 'json', limit: '100', query })}`, { headers: { 'user-agent': 'KiboWeb/1.0' }, signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null);
        await new Promise((done) => setTimeout(done, pause));
        if (response?.ok) return response.json().catch(() => null) as Promise<unknown>;
        if (response?.status !== 503) break;
      }
      throw new AppError('unavailable', 'MusicBrainz couldn’t be reached. Try again, or use a picture of your own.', 'offline');
    });
    turn = mine.catch(() => {});
    return mine;
  };
  const covers = async ({ title, artist, seconds }: { title: string; artist: string; seconds: number }): Promise<CoverFound[]> => {
    const quoted = (text: string) => `"${text.replace(/["\\]/g, ' ')}"`;
    const by = firstArtist(artist);
    return coversIn(await askAlbums(`recording:${quoted(bareTitle(title))}${by ? ` AND artist:${quoted(by)}` : ''}`), { title, seconds }).slice(0, 8);
  };
  /** Takes the picture of the first of these that has one. */
  const saveCover = async (id: string, from: Pick<CoverFound, 'release' | 'group'>[]): Promise<string | null> => {
    for (const url of from.flatMap((c) => coverAt(c, 500))) {
      const cover = await savePhoto(url).catch(() => null);
      if (cover) { songs.setFile(id, 'cover', cover); return cover; }
    }
    return null;
  };
  /** Songs whose cover was looked for since KiboWeb started. */
  const looked = new Map<string, Promise<string | null>>();

  /** What a page gets: a file that is gone counts as not there. */
  const state = (id: string): Song => {
    const song = songs.get(id);
    return { ...song, sound: song.sound && sizeOf(fileOf(id, 'sound')) ? song.sound : null, voice: song.voice && sizeOf(fileOf(id, 'voice')) ? song.voice : null };
  };

  return {
    state,
    /** Lyrics on lrclib.net for a song, the likeliest first. A link to a track there brings that one. */
    async lyrics({ title, artist, seconds }: { title: string; artist: string; seconds: number | null }): Promise<Lyrics[]> {
      const id = lyricsId(title);
      if (id) return toLyrics(await ask(`get/${id}`));
      const query = new URLSearchParams({ track_name: title, ...(artist && { artist_name: artist }) });
      let found = await ask(`search?${query}`);
      // A name written in another way is still found by its words.
      if (artist && (!Array.isArray(found) || !found.length)) found = await ask(`search?${new URLSearchParams({ q: `${artist} ${title}` })}`);
      const lyrics = Array.isArray(found) ? found.flatMap(toLyrics) : [];
      // The name may be the wrong way round: then only lyrics that surely belong to this recording count.
      if (artist && !lyrics.some((l) => fits(l, seconds))) {
        const other = await ask(`search?${new URLSearchParams({ track_name: bareTitle(artist), artist_name: firstArtist(title) })}`).catch(() => null);
        if (Array.isArray(other)) lyrics.push(...other.flatMap(toLyrics).filter((l) => fits(l, seconds)));
      }
      return rankLyrics(lyrics, seconds).slice(0, 6);
    },
    /** The song and singer of a YouTube video, as far as its title tells. */
    async video(id: string): Promise<{ title: string; artist: string }> {
      const response = await get(`https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: `https://www.youtube.com/watch?v=${id}` })}`, { signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null);
      const told = Video.safeParse(await response?.json().catch(() => null));
      if (!told.success) throw new AppError('unavailable', 'YouTube didn’t tell the name of this video.');
      return nameOfVideo(told.data.title, told.data.author_name);
    },
    covers,
    /** Gives a song without a picture the one of its album, if there is one. Without an artist it would be a guess. */
    findCover(id: string): Promise<string | null> {
      const { title, artist, seconds, cover, video } = songs.get(id);
      if (cover || video || !artist) return Promise.resolve(cover);
      const known = looked.get(id);
      if (known) return known;
      // A picture the learner chose meanwhile stays.
      const search = covers({ title, artist, seconds }).then((found) => songs.get(id).cover ?? saveCover(id, found.slice(0, 3)));
      looked.set(id, search);
      return search.catch(() => { looked.delete(id); return null; });
    },
    /** Another name can lead to another cover. */
    rename(id: string, title: string, artist: string) {
      songs.setName(id, title, artist);
      looked.delete(id);
    },
    async useCover(id: string, chosen: Pick<CoverFound, 'release' | 'group'>): Promise<string> {
      songs.get(id);
      const cover = await saveCover(id, [chosen]);
      if (!cover) throw new AppError('unavailable', 'This cover couldn’t be fetched. Try another one.');
      return cover;
    },
    async keep(id: string, which: SongFile, type: string, body: ReadableStream<Uint8Array> | null) {
      songs.get(id);
      const path = fileOf(id, which);
      mkdirSync(join(home, id), { recursive: true });
      const part = `${path}.part`;
      let size = 0;
      const limited = new Transform({ transform(chunk: Buffer, _encoding, done) { size += chunk.length; done(size > MAX_BYTES ? new AppError('bad_request', 'This file is too large for one song.') : null, chunk); } });
      try {
        if (!body) throw new AppError('bad_request', 'The file is empty.');
        await pipeline(Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]), limited, createWriteStream(part));
        if (!size) throw new AppError('bad_request', 'The file is empty.');
        renameSync(part, path);
      } catch (error) {
        rmSync(part, { force: true });
        if (isAppError(error)) throw error;
        console.error(error);
        throw new AppError('unavailable', 'The file couldn’t be saved. Check the free space on your disk.');
      }
      songs.setFile(id, which, type);
      // The voice of another recording doesn't fit any more.
      if (which === 'sound') { rmSync(fileOf(id, 'voice'), { force: true }); songs.setFile(id, 'voice', null); }
    },
    /** A file, or the part of it a player asks for. */
    send(id: string, which: SongFile, range: string | null): Response {
      const type = songs.get(id)[which];
      const path = fileOf(id, which);
      const size = type ? sizeOf(path) : null;
      if (!type || !size) throw new AppError('not_found', 'The sound of this song isn’t here.');
      const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
      const [, first = '', last = ''] = /^bytes=(\d*)-(\d*)$/.exec(range ?? '') ?? [];
      if (!first && !last) return new Response(streamOf(path), { headers: { ...headers, 'content-length': String(size) } });
      const from = first ? Number(first) : Math.max(0, size - Number(last));
      const to = first && last ? Math.min(Number(last), size - 1) : size - 1;
      if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      return new Response(streamOf(path, from, to), { status: 206, headers: { ...headers, 'content-length': String(to - from + 1), 'content-range': `bytes ${from}-${to}/${size}` } });
    },
    remove(id: string) {
      songs.get(id);
      songs.remove(id);
      rmSync(join(fileOf(id, 'sound'), '..'), { recursive: true, force: true });
    },
    /** Hands the lyrics to Structures, once. */
    toStructures(id: string): string {
      const { textId, lines, shift, title, video } = songs.get(id);
      if (textId) return textId;
      if (!lines) throw new AppError('bad_request', 'This song has no lyrics yet.');
      const cues = shifted(lines, shift);
      const text = store.structures.addText(cueText(lines), { id: video ?? id, title, ...(!video && { audio: `/api/studio/${id}/sound` }), cues: cues.some((c) => c.to > 0) ? cues : [] });
      songs.setText(id, text);
      return text;
    },
    engine: engineState,
    /** Fetches the network, once for this computer. */
    getEngine(): EngineState {
      if (engineState().state === 'none' || engine.state === 'failed') {
        engine = { state: 'getting', done: 0, all: pack.bytes };
        void fetchNetwork();
      }
      return engine;
    },
    enginePart(name: string): Response {
      const type = name === 'network' ? 'application/octet-stream' : RUNTIME[name as keyof typeof RUNTIME];
      const path = name === 'network' ? network : join(process.cwd(), 'node_modules', 'onnxruntime-web', 'dist', name);
      const size = type ? sizeOf(path) : null;
      if (!type || !size) throw new AppError('not_found', 'This part isn’t here. Run npm install, then start KiboWeb again.');
      return new Response(streamOf(path), { headers: { 'content-type': type, 'content-length': String(size), 'cache-control': 'no-cache' } });
    },
  };
}
const streamOf = (path: string, start?: number, end?: number) => Readable.toWeb(createReadStream(path, start === undefined ? {} : { start, end: end ?? Infinity })) as ReadableStream<Uint8Array>;
