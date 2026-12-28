// What the browser does with the sound of a song: reads what the file says about itself, takes the voice out and packs it.
import { RATE, type Stereo } from '../core/voice';
import { nameOfFile } from '../core/songs';
import type { FromWorker } from './voice.worker';

export interface FileFacts { title: string; artist: string; seconds: number; cover: Blob | null; type: string }
const TYPES: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm' };
const typeOf = (file: File) => TYPES[/\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? ''] ?? (/^(audio|video)\/[\w.+-]+$/.test(file.type) ? file.type : null);

/** How long a file plays in this browser. Null when it can't play it. */
const lengthOf = (file: File) => new Promise<number | null>((resolve) => {
  const sound = new Audio();
  const url = URL.createObjectURL(file);
  const end = (seconds: number | null) => { URL.revokeObjectURL(url); resolve(seconds); };
  sound.onloadedmetadata = () => end(Number.isFinite(sound.duration) && sound.duration > 0 ? sound.duration : null);
  sound.onerror = () => end(null);
  sound.preload = 'metadata';
  sound.src = url;
});

/** Null when the file is not a song this browser can play. */
export async function readFile(file: File): Promise<FileFacts | null> {
  const type = typeOf(file);
  const seconds = type && await lengthOf(file);
  if (!type || !seconds) return null;
  const named = nameOfFile(file.name);
  const facts: FileFacts = { ...named, seconds, cover: null, type };
  try {
    const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
    const tags = await new Input({ formats: ALL_FORMATS, source: new BlobSource(file) }).getMetadataTags();
    const picture = tags.images?.find((i) => i.kind === 'coverFront') ?? tags.images?.[0];
    return { ...facts, title: tags.title?.trim() || named.title, artist: tags.artist?.trim() || named.artist, cover: picture ? new Blob([picture.data as Uint8Array<ArrayBuffer>], { type: picture.mimeType }) : null };
  } catch {
    // It plays, and its name says enough.
    return facts;
  }
}

/** Sends a file as it is. */
export async function sendFile<T = void>(id: string, of: 'sound' | 'voice' | 'cover', file: Blob, type: string): Promise<T> {
  const reply = await fetch(`/api/studio/${id}/sound?${new URLSearchParams({ of, type })}`, { method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream' } })
    .catch(() => { throw new Error('KiboWeb isn’t running. Start it again.'); });
  if (!reply.ok) throw new Error(((await reply.json().catch(() => null)) as { message?: string } | null)?.message ?? 'The file couldn’t be saved.');
  return (await reply.json().catch(() => undefined)) as T;
}

/** Finds the voice in a song. `onPiece` is told how far it is, and whether the graphics card does the work. */
export function findVoice(song: Stereo, onPiece: (done: number, all: number, card: boolean) => void, signal: AbortSignal): Promise<Stereo> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
    const end = () => worker.terminate();
    signal.addEventListener('abort', () => { end(); reject(new Error('stopped')); }, { once: true });
    worker.onerror = (e) => { end(); reject(new Error(e.message || 'The work couldn’t start')); };
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.kind === 'piece') return onPiece(data.done, data.all, data.card);
      end();
      if (data.kind === 'done') resolve(data.voice);
      else reject(new Error(data.message));
    };
    worker.postMessage(song, [song[0].buffer, song[1].buffer]);
  });
}

/** The whole song as numbers, both sides at the rate the network knows. */
export async function decode(bytes: ArrayBuffer): Promise<Stereo> {
  const sound = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(bytes);
  const left = sound.getChannelData(0).slice();
  return [left, sound.numberOfChannels > 1 ? sound.getChannelData(1).slice() : left.slice()];
}

/** The voice as a small file, about a megabyte a minute. */
export async function pack(voice: Stereo): Promise<{ blob: Blob; type: string }> {
  const { AudioBufferSource, BufferTarget, canEncodeAudio, Mp4OutputFormat, Output, WavOutputFormat } = await import('mediabunny');
  const peak = voice.reduce((most, side) => side.reduce((m, x) => Math.max(m, Math.abs(x)), most), 0);
  const sound = new AudioBuffer({ length: voice[0].length, numberOfChannels: 2, sampleRate: RATE });
  // Louder than a file can hold would crackle.
  voice.forEach((side, i) => { if (peak > 1) for (let k = 0; k < side.length; k++) side[k] = (side[k] ?? 0) / peak; sound.copyToChannel(side as Float32Array<ArrayBuffer>, i); });
  const bitrate = 160_000;
  const options = { numberOfChannels: 2, sampleRate: RATE, bitrate };
  const codec = (await canEncodeAudio('opus', options)) ? 'opus' as const : (await canEncodeAudio('aac', options)) ? 'aac' as const : null;
  const target = new BufferTarget();
  const output = new Output({ format: codec ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WavOutputFormat(), target });
  const source = new AudioBufferSource(codec ? { codec, bitrate } : { codec: 'pcm-s16' });
  output.addAudioTrack(source);
  await output.start();
  await source.add(sound);
  source.close();
  await output.finalize();
  const type = codec ? 'audio/mp4' : 'audio/wav';
  return { blob: new Blob([target.buffer ?? new ArrayBuffer(0)], { type }), type };
}
