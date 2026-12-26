import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cueText, momentOf, readCaptions, readTimes, videoId } from '../lib/core/cues';
import { cleanTranscript } from '../lib/core/transcript';
import { openStore } from '../lib/store';
import { belongs, chooseTrack, fetchCaptions } from '../lib/youtube';

const ID = 'dQw4w9WgXcQ';

test('knows a YouTube link in all its forms, and nothing else', () => {
  for (const link of [`https://www.youtube.com/watch?v=${ID}&t=42s`, `youtu.be/${ID}?si=abc`, `https://m.youtube.com/watch?app=desktop&v=${ID}`, `https://youtube.com/shorts/${ID}`, `https://www.youtube.com/live/${ID}`, ` https://www.youtube.com/embed/${ID} `])
    assert.equal(videoId(link), ID, link);
  for (const other of ['', 'hello', `https://example.com/watch?v=${ID}`, 'https://www.youtube.com/@someone', 'https://youtu.be/short', `watch https://youtu.be/${ID}`, `https://youtube.com.evil.com/watch?v=${ID}`]) assert.equal(videoId(other), null, other);
});

const json = JSON.stringify({ events: [
  { tStartMs: 0, dDurationMs: 9000 },
  { tStartMs: 1000, dDurationMs: 4000, segs: [{ utf8: 'so the thing' }, { utf8: ' about work' }] },
  { tStartMs: 3000, dDurationMs: 10, aAppend: 1, segs: [{ utf8: '\n' }] },
  { tStartMs: 3000, dDurationMs: 4000, segs: [{ utf8: 'is that it never ends' }] },
  { tStartMs: 7000, dDurationMs: 2000, segs: [{ utf8: '[Music]' }] },
  { tStartMs: 60000, dDurationMs: 2000, segs: [{ utf8: 'bye' }] },
] });

test('reads captions, and finds when a sentence was said', () => {
  const cues = readCaptions(json);
  assert.deepEqual(cues, [{ from: 1, to: 3, text: 'so the thing about work' }, { from: 3, to: 7, text: 'is that it never ends' }, { from: 60, to: 62, text: 'bye' }]);
  const at = momentOf(cues, 'The *thing about* work *is that* it never ends.');
  assert.ok(at && at.from > 0.6 && at.from < 1 && at.to > 7.5 && at.to < 7.7, JSON.stringify(at));
  assert.equal(momentOf(cues, 'Not said.'), null);
  assert.ok((momentOf(cues, 'bye')?.from ?? 0) > 59);
  assert.deepEqual(readCaptions(''), []);
});

test('reads the times of a pasted transcript and of a subtitle file', () => {
  const pasted = '0:00\nso today\n0:05 we talk\n1:02:10\nat 5:30 sharp';
  assert.deepEqual(readTimes(pasted).map((c) => [c.from, c.text]), [[0, 'so today'], [5, 'we talk'], [3730, 'at 5:30 sharp']]);
  assert.deepEqual(readTimes('1\n00:00:01,500 --> 00:00:03,000\n<i>Hello</i> there.\n\n2\n00:00:03,000 --> 00:00:05,000\nHow are\nyou?'), [{ from: 1.5, to: 3, text: 'Hello there.' }, { from: 3, to: 5, text: 'How are you?' }]);
  assert.deepEqual(readTimes('No times here.\nAt all.'), []);
  assert.ok(momentOf(readTimes(pasted), 'we talk'));
  assert.ok(belongs(readTimes(pasted), cleanTranscript(pasted)));
  assert.ok(!belongs(readTimes(pasted), 'Another text that has nothing to do with it.'));
});

const tracks = [{ baseUrl: 'https://www.youtube.com/api/timedtext?lang=ar', languageCode: 'ar' }, { baseUrl: 'https://www.youtube.com/api/timedtext?auto', languageCode: 'en', kind: 'asr' }, { baseUrl: 'https://www.youtube.com/api/timedtext?mine&fmt=srv3', languageCode: 'en-GB' }];
const player = (more: object) => JSON.stringify({ playabilityStatus: { status: 'OK' }, videoDetails: { title: 'A talk' }, captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } }, ...more });
const web = (...replies: string[]) => {
  const asked: string[] = [];
  return { asked, get: (async (url: string) => (asked.push(url), new Response(replies.shift() ?? ''))) as unknown as typeof fetch };
};

test('gets the captions someone wrote, and says why when there are none', async () => {
  assert.equal(chooseTrack(tracks, 'en'), tracks[2]);
  assert.equal(chooseTrack(tracks.slice(0, 2), 'en'), tracks[1]);
  const w = web(player({}), json);
  const got = await fetchCaptions(ID, 'en', w.get);
  assert.equal(got.title, 'A talk');
  assert.match(cueText(got.cues), /never ends/);
  assert.match(w.asked[1] ?? '', /mine=&fmt=json3$/);
  await assert.rejects(fetchCaptions(ID, 'de', web(player({})).get), /no captions in German/);
  await assert.rejects(fetchCaptions(ID, 'en', web(JSON.stringify({ playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot' } })).get), /didn’t give/);
  await assert.rejects(fetchCaptions(ID, 'en', web(JSON.stringify({ playabilityStatus: { status: 'ERROR' } })).get), /isn’t there/);
  await assert.rejects(fetchCaptions(ID, 'en', web(player({}), '').get), /didn’t give/);
  const elsewhere = player({ captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: 'https://example.com/x', languageCode: 'en' }] } } });
  await assert.rejects(fetchCaptions(ID, 'en', web(elsewhere).get), /didn’t give/);
});

test('a text keeps its video and the title of the video', () => {
  const store = openStore(':memory:');
  const id = store.structures.addText('Some text.', { id: ID, title: 'A talk', cues: readCaptions(json) });
  store.structures.setFound(id, { title: 'Made up', level: 'B2', structures: [], known: [] });
  assert.equal(store.structures.text(id).title, 'A talk');
  assert.equal(store.structures.text(id).video?.cues.length, 3);
  assert.equal(store.structures.text(store.structures.addText('Other text.')).video, null);
});
