import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import type { Lyrics } from '../lib/contract';
import { bareTitle, coversIn, firstArtist } from '../lib/core/covers';
import { linesOfLyrics, lyricsId, nameOfFile, nameOfVideo, rankLyrics, readLrc, rightWay, shifted } from '../lib/core/songs';
import { PIECE, soundOf, spectrumOf, voiceOf, type Stereo } from '../lib/core/voice';
import { openStore } from '../lib/store';
import { createStudio } from '../lib/studio';

const LRC = '[ar:Nobody]\n[00:01.50]The kettle sings at seven\n[00:04.00] The window counts the rain\n[00:06.00]\n[00:20.25]I fold the paper morning\n[01:02.00][01:30.00](Chorus)\n[01:32.00]And put it back again';

test('lyrics with times become lines that end where the next begins', () => {
  const lines = readLrc(LRC) ?? [];
  assert.deepEqual(lines.map((l) => [l.from, l.to]), [[1.5, 4], [4, 6], [20.25, 30.25], [92, 102]]);
  assert.equal(readLrc('Just words\nand more words'), null);
  assert.equal(readLrc('[offset:500]\n[00:02.00]One line\n[00:03.00]<00:03.00> Two <00:03.40> lines')?.[1]?.text, 'Two lines');
  assert.equal(readLrc('[offset:500]\n[00:02.00]One line\n[00:03.00]Two lines')?.[0]?.from, 1.5);
  // The same line twice is sung twice.
  assert.equal(readLrc('[00:10.00][00:20.00]Again\n[00:15.00]Between')?.length, 3);
  assert.ok(linesOfLyrics('First line here\nSecond line here').every((l) => l.to === 0));
  assert.deepEqual(shifted(lines, 2)[0], { from: 3.5, to: 6, text: 'The kettle sings at seven' });
  assert.equal(shifted(lines, -5)[0]?.from, 0);
});

test('names of files and links to lyrics are read', () => {
  assert.deepEqual(nameOfFile('03 - The Lamps - Paper Morning (Official Audio).mp3'), { artist: 'The Lamps', title: 'Paper Morning' });
  assert.deepEqual(nameOfFile('Paper_Morning.m4a'), { artist: '', title: 'Paper Morning' });
  assert.deepEqual(nameOfVideo('The Lamps - Paper Morning (Official Video)', 'Some Label'), { artist: 'The Lamps', title: 'Paper Morning' });
  assert.deepEqual(nameOfVideo('Paper Morning', 'The Lamps - Topic'), { artist: 'The Lamps', title: 'Paper Morning' });
  assert.deepEqual(nameOfVideo('The Lamps - Paper Morning Lyrics', 'Some Label'), { artist: 'The Lamps', title: 'Paper Morning' });
  assert.deepEqual(nameOfFile('Lyrics.mp3'), { artist: '', title: 'Lyrics' });
  assert.equal(lyricsId('https://lrclib.net/tracks/42103065'), 42103065);
  assert.equal(lyricsId('Paper Morning'), null);
});

test('a name that was read the wrong way round is turned', () => {
  const found = { title: 'Paper Morning', artist: 'The Lamps' };
  assert.deepEqual(rightWay({ title: 'The Lamps feat. Nina Vale', artist: 'Paper Morning' }, found), { title: 'Paper Morning', artist: 'The Lamps feat. Nina Vale' });
  assert.deepEqual(rightWay({ title: 'Paper Morning (Live)', artist: 'The Lamps' }, found), { title: 'Paper Morning (Live)', artist: 'The Lamps' });
  assert.deepEqual(rightWay({ title: 'Lamps', artist: 'Lamps' }, { title: 'Lamps', artist: 'Lamps' }), { title: 'Lamps', artist: 'Lamps' });
  assert.deepEqual(rightWay({ title: 'x', artist: '' }, null), { title: 'x', artist: '' });
});

const lyrics = (id: number, seconds: number, timed: boolean): Lyrics => ({ id, title: 'x', artist: 'y', album: '', seconds, timed, text: `text ${id}` });
test('lyrics of this recording come first', () => {
  assert.deepEqual(rankLyrics([lyrics(1, 180, false), lyrics(2, 240, true), lyrics(3, 181, true)], 180).map((l) => l.id), [3, 2, 1]);
  const live = lyrics(4, 240, true);
  assert.deepEqual(rankLyrics([live, { ...live, id: 5, seconds: 180 }], 180).map((l) => l.id), [5]);
});

test('the cover of a song comes from its album, not from a concert or a collection', async () => {
  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const release = (n: number, title: string, date: string, status = 'Official', kinds?: string[]) => ({ id: uuid(n), title, date, status, 'release-group': { id: uuid(n + 100), title, ...(kinds && { 'secondary-types': kinds }) } });
  const answer = { recordings: [
    { title: 'Paper Morning', length: 180_000, releases: [release(1, 'Best of', '2001', 'Official', ['Compilation']), release(2, 'Small Hours', '2004-05'), release(3, 'Paper Morning', '2003-01'), { broken: true }] },
    { title: 'Paper Morning', length: 240_000, releases: [release(4, 'In the Park', '1999', 'Bootleg', ['Live'])] },
    { title: 'Paper Morning in June', length: 180_000, releases: [release(5, 'Other', '1990')] },
  ] };
  assert.equal(bareTitle('Paper Morning FT. Nina Vale'), 'Paper Morning');
  assert.equal(bareTitle('Paper Morning (feat. Nina Vale) [Explicit]'), 'Paper Morning');
  assert.equal(firstArtist('The Lamps feat. Nina Vale'), 'The Lamps');
  assert.equal(firstArtist('Marlow & Pine'), 'Marlow & Pine');
  assert.deepEqual(coversIn(answer, { title: 'Paper Morning ft. Nina', seconds: 180 }).map((c) => c.title), ['Paper Morning', 'Small Hours', 'Best of', 'In the Park']);

  const store = openStore(':memory:');
  let busy = 2;
  const asked: string[] = [];
  const get = ((url: string) => { asked.push(url); return Promise.resolve(busy-- > 0 ? new Response('', { status: 503 }) : Response.json(answer)); }) as typeof fetch;
  const saved: string[] = [];
  const savePhoto = (url: string) => { saved.push(url); return url.includes('/release-group/') ? Promise.resolve('/api/photos/x.jpg') : Promise.reject(new Error('404')); };
  const studio = createStudio(store, '/nowhere', { get, savePhoto, pause: 0 });
  const song = { title: 'Paper Morning', artist: 'The Lamps', seconds: 180, video: null, lines: null };
  const id = store.songs.add(song);
  assert.deepEqual(await Promise.all([studio.findCover(id), studio.findCover(id)]), ['/api/photos/x.jpg', '/api/photos/x.jpg']);
  assert.equal(asked.length, 3);
  assert.equal(saved.length, 2);
  assert.equal(store.songs.get(id).cover, '/api/photos/x.jpg');
  // Nothing is guessed without an artist.
  assert.equal(await studio.findCover(store.songs.add({ ...song, artist: '' })), null);
  assert.equal(asked.length, 3);
  store.close();
});

test('a sound survives the way to its spectrum and back, and the pieces fit together', async () => {
  const wave = (n: number, by: number) => Float32Array.from({ length: n }, (_, i) => Math.sin(i * by) * 0.4);
  const piece: Stereo = [wave(PIECE, 0.05), wave(PIECE, 0.013)];
  const back = soundOf(spectrumOf(piece));
  for (let i = 5000; i < PIECE - 5000; i += 501) for (const side of [0, 1] as const) assert.ok(Math.abs((back[side][i] ?? 9) - (piece[side][i] ?? 0)) < 0.001);
  // A network that hears nothing but voice gives the song back.
  const song: Stereo = [wave(PIECE + 90_000, 0.05), wave(PIECE + 90_000, 0.013)];
  const told: number[] = [];
  const voice = await voiceOf(song, ({ mix }) => {
    const out = new Float32Array(8 * PIECE);
    out.set(mix.data, 6 * PIECE);
    return Promise.resolve({ spectrum: new Float32Array(16 * 2048 * 336), wave: out });
  }, (done) => told.push(done));
  assert.deepEqual(told, [1, 2]);
  for (let i = 0; i < song[0].length; i += 997) assert.ok(Math.abs((voice[0][i] ?? 9) - (song[0][i] ?? 0)) < 1e-4);
});

test('the Studio keeps files, sends parts of them and forgets them with the song', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'));
  const store = openStore(':memory:');
  // A tar archive with a file before the one that is wanted.
  const entry = (name: string, content: Buffer) => {
    const head = Buffer.alloc(512);
    head.write(name);
    head.write(content.length.toString(8).padStart(11, '0'), 124);
    return Buffer.concat([head, content, Buffer.alloc((512 - (content.length % 512)) % 512)]);
  };
  const network = Buffer.from('n'.repeat(1300));
  const tgz = gzipSync(Buffer.concat([entry('package/other', Buffer.from('zzz')), entry('package/htdemucs.onnx', network), Buffer.alloc(1024)]));
  const asked: string[] = [];
  const get = ((url: string) => {
    asked.push(url);
    if (url.includes('npmjs')) return Promise.resolve(new Response(new Uint8Array(tgz)));
    if (url.includes('/get/')) return Promise.resolve(Response.json({ id: 7, trackName: 'Paper Morning', artistName: 'The Lamps', duration: 100, plainLyrics: 'x', syncedLyrics: LRC }));
    // Under the name the wrong way round there are only words.
    if (url.includes('track_name=The+Lamps')) return Promise.resolve(Response.json([{ id: 5, trackName: 'The Lamps', artistName: 'Paper Morning', duration: 100, plainLyrics: 'words' }]));
    return Promise.resolve(Response.json([{ id: 1, trackName: 'Paper Morning', duration: 300, plainLyrics: 'words' }, { id: 2, trackName: 'Paper Morning', duration: 100, syncedLyrics: LRC }]));
  }) as typeof fetch;
  const pack = { url: 'https://registry.npmjs.org/x.tgz', sha512: createHash('sha512').update(tgz).digest('base64'), bytes: tgz.length, file: 'package/htdemucs.onnx' };
  const studio = createStudio(store, dir, { get, pack });

  assert.deepEqual((await studio.lyrics({ title: 'Paper Morning', artist: 'The Lamps', seconds: 100 })).map((l) => l.id), [2, 1]);
  assert.deepEqual((await studio.lyrics({ title: 'The Lamps feat. Nina Vale', artist: 'Paper Morning', seconds: 100 })).map((l) => l.id), [2, 5]);
  assert.equal((await studio.lyrics({ title: 'https://lrclib.net/tracks/7', artist: '', seconds: null }))[0]?.artist, 'The Lamps');

  const id = store.songs.add({ title: 'Paper Morning', artist: 'The Lamps', seconds: 100, video: null, lines: linesOfLyrics(LRC) });
  const bytes = (text: string) => new Response(text).body;
  await studio.keep(id, 'sound', 'audio/mpeg', bytes('0123456789'));
  await studio.keep(id, 'voice', 'audio/mp4', bytes('voice'));
  assert.equal(studio.state(id).voice, 'audio/mp4');
  const part = studio.send(id, 'sound', 'bytes=2-4');
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await part.text(), '234');
  assert.equal(studio.send(id, 'sound', 'bytes=50-').status, 416);
  // Another recording takes the old voice away.
  await studio.keep(id, 'sound', 'audio/mpeg', bytes('other'));
  assert.equal(studio.state(id).voice, null);
  await assert.rejects(studio.keep(id, 'voice', 'audio/mp4', null));

  const text = studio.toStructures(id);
  assert.equal(studio.toStructures(id), text);
  assert.equal(store.structures.text(text).video?.audio, `/api/studio/${id}/sound`);
  store.songs.setShift(id, 1.5);
  assert.equal(studio.state(id).shift, 1.5);

  assert.equal(studio.engine().state, 'none');
  assert.equal(studio.getEngine().state, 'getting');
  while (studio.engine().state === 'getting') await new Promise((r) => setTimeout(r, 5));
  assert.equal(studio.engine().state, 'ready');
  assert.equal(await studio.enginePart('network').text(), network.toString());
  assert.throws(() => studio.enginePart('../../kiboweb.db'));

  // A download that is not what was expected is never used.
  const other = createStudio(store, join(dir, 'b'), { get, pack: { ...pack, sha512: 'x' } });
  const complain = console.error;
  console.error = () => {};
  other.getEngine();
  while (other.engine().state === 'getting') await new Promise((r) => setTimeout(r, 5));
  console.error = complain;
  assert.equal(other.engine().state, 'failed');

  studio.remove(id);
  assert.throws(() => studio.state(id));
  assert.equal(store.songs.list().length, 0);
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
