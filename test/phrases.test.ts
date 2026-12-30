import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nudged, phrasesOf } from '../lib/core/phrases';
import { readWatching } from '../lib/core/watching';

const texts = (text: string, size: 'sentence' | 'part' = 'sentence') => phrasesOf([{ from: 10, to: 20, text }], size).map((p) => p.text);

test('a line with several sentences is cut into them, and a name is set apart', () => {
  const [one, two] = phrasesOf([{ from: 10, to: 20, text: 'Neil: Dr. Smith was late today. Nobody knew the reason why.' }], 'sentence');
  assert.equal(one?.who, 'Neil');
  assert.equal(one?.text, 'Dr. Smith was late today.');
  assert.equal(two?.text, 'Nobody knew the reason why.');
  assert.equal(one?.from, 10);
  assert.equal(two?.to, 20);
  assert.ok(one && two && one.to > two.from && one.to < 16 && two.from > 13);
});

test('tiny pieces stay with their neighbours', () => {
  assert.deepEqual(texts('Yes. That is what happened to them.'), ['Yes. That is what happened to them.']);
  assert.deepEqual(texts('That is what happened to them. Right?'), ['That is what happened to them. Right?']);
  assert.deepEqual(texts('Well'), ['Well']);
});

test('a long sentence comes in parts, and nothing of it is lost', () => {
  const long = 'While as many as 1 in 10 people live with a personality disorder, these diagnoses still carry a lot of stigma, within society and even within the mental health system itself.';
  const parts = texts(long, 'part');
  assert.ok(parts.length >= 3 && parts.every((p) => p.split(' ').length <= 13));
  assert.equal(parts.join(' '), long);
});

test('a text without times keeps none', () => {
  assert.ok(phrasesOf([{ from: 0, to: 0, text: 'This is the first one. This is the second one.' }], 'sentence').every((p) => p.from === 0 && p.to === 0));
});

test('start and end can be moved, but never past each other', () => {
  assert.deepEqual(nudged({ from: 10, to: 12 }, [-0.5, 1]), { from: 9.5, to: 13 });
  assert.deepEqual(nudged({ from: 0, to: 1 }, [-1, -5]), { from: 0, to: 0.4 });
});

test('a broken or old cookie gives the usual way', () => {
  assert.equal(readWatching('%').view, 'text');
  assert.equal(readWatching('{"pace":0.85}').pace, 0.85);
  assert.equal(readWatching('{"volume":30}').volume, 30);
  assert.deepEqual(readWatching(encodeURIComponent('{"view":"one","pace":9}')), { view: 'one', pace: 1, volume: 100, meaning: false, size: 'sentence', after: 'on', rounds: 1, onward: false, echo: true });
});
