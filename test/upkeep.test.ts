import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createBackup } from '../lib/backup';
import type { CheckResult } from '../lib/contract';
import { suggestRating } from '../lib/core/suggest';
import { readZip, writeZip } from '../lib/core/zip';
import { openStore } from '../lib/store';
import { card } from './helpers';

const DAY = 86_400_000;
const right: CheckResult = { verdict: 'correct', said: [], better: 'I had to *postpone* it.', points: [], otherWord: null };
const at = (dir = ':memory:') => {
  const clock = { now: Date.UTC(2026, 11, 1, 12) };
  const store = openStore(dir, () => clock.now);
  store.restore('00000000-0000-4000-8000-000000000001', card);
  store.accept(['00000000-0000-4000-8000-000000000001']);
  return { store, clock, id: '00000000-0000-4000-8000-000000000001' };
};

test('a right sentence without the word of the card is not offered as easy', () => {
  assert.equal(suggestRating(right, []), 'easy');
  assert.equal(suggestRating({ ...right, otherWord: 'x' }, []), 'hard');
});

test('a grade can be taken back once, with everything it counted', () => {
  const { store, id } = at();
  const before = store.get(id);
  const counted = store.counts();
  store.review({ cardId: id, rating: 'again', answer: 'I postpone it.', result: right, aloud: true });
  assert.equal(store.get(id).reps, 1);
  store.undoReview(id);
  assert.deepEqual(store.get(id), before);
  assert.deepEqual(store.counts(), counted);
  assert.equal(store.lastReview(id), null);
  assert.equal(store.game.goals().today.reviews, 0);
  assert.throws(() => store.undoReview(id), /taken back/);
});

test('a paused word is not reviewed until it starts again', () => {
  const { store, id } = at();
  store.pause(id, true);
  assert.equal(store.queue().length, 0);
  assert.equal(store.counts().due, 0);
  assert.equal(store.words()[0]?.paused, true);
  store.pause(id, false);
  assert.equal(store.queue().length, 1);
});

test('what was said is kept with its repair', () => {
  const { store, id } = at();
  store.review({ cardId: id, rating: 'good', answer: 'I postpone it yesterday.', result: { ...right, verdict: 'fix' } });
  store.review({ cardId: id, rating: 'hard', answer: '', result: null });
  store.review({ cardId: id, rating: 'easy', answer: 'We postponed it.', result: right });
  assert.deepEqual(store.said(id).map((s) => [s.answer, s.better]), [['We postponed it.', null], ['I postpone it yesterday.', right.better]]);
});

test('words move from new to known, and the hardest are named', () => {
  const { store, clock, id } = at();
  assert.equal(store.learned().new, 1);
  store.review({ cardId: id, rating: 'again', answer: '', result: null });
  assert.equal(store.learned().learning, 1);
  for (let i = 0; i < 6; i++) { clock.now = store.get(id).due + 1000; store.review({ cardId: id, rating: 'easy', answer: '', result: null }); }
  assert.equal(store.learned().known, 1);
  clock.now = store.get(id).due + 1000;
  store.review({ cardId: id, rating: 'again', answer: '', result: null });
  assert.deepEqual(store.learned().hardest.map((h) => h.term), [card.term]);
});

test('study logged for yesterday adds hours and no streak day', () => {
  const { store, clock } = at();
  store.log('watching', 60, true);
  assert.equal(store.progress().hours, 1);
  assert.equal(store.game.streak().count, 0);
  clock.now += DAY;
  store.log('watching', 60);
  assert.equal(store.game.streak().count, 1);
});

test('a zip can be read back, and a damaged one is refused', () => {
  const entries = [{ name: 'a.txt', bytes: Buffer.from('hello') }, { name: 'photos/ب.png', bytes: Buffer.alloc(3000, 7) }];
  const zip = writeZip(entries);
  assert.deepEqual(readZip(zip), entries);
  assert.equal(readZip(Buffer.from('nothing')), null);
  const spoiled = Buffer.from(zip);
  spoiled[36] = (spoiled[36] ?? 0) + 1;
  assert.equal(readZip(spoiled), null);
});

test('a copy brings everything back, and leaves the keys out and alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kiboweb-'));
  const photo = `${'a'.repeat(24)}.png`;
  mkdirSync(join(dir, 'photos'));
  writeFileSync(join(dir, 'photos', photo), 'picture');
  const { store, id } = at(join(dir, 'kiboweb.db'));
  store.saveKey('PIXABAY_API_KEY', 'secret-key-1');
  store.review({ cardId: id, rating: 'good', answer: 'We postponed it.', result: right });
  const zip = createBackup(store, dir).save();
  assert.equal(zip.includes('secret-key-1'), false);

  const other = mkdtempSync(join(tmpdir(), 'kiboweb-'));
  const target = openStore(join(other, 'kiboweb.db'));
  target.saveKey('PIXABAY_API_KEY', 'my-own-key');
  const backup = createBackup(target, other);
  assert.throws(() => backup.bring(Buffer.from('not a zip')), /isn’t a copy/);
  assert.throws(() => backup.bring(writeZip([{ name: 'kiboweb.db', bytes: Buffer.from('SQLite format 3\0broken') }])), /Nothing was changed/);
  const before = backup.bring(Buffer.concat([zip]));
  assert.equal(target.words()[0]?.data?.term, card.term);
  assert.equal(target.said(id).length, 1);
  assert.equal(target.savedKey('PIXABAY_API_KEY'), 'my-own-key');
  assert.equal(readFileSync(join(other, 'photos', photo), 'utf8'), 'picture');
  assert.deepEqual(readdirSync(other).filter((n) => n.startsWith('copy-')), []);
  assert.ok(readdirSync(other).includes(before));
  // It goes on as before.
  target.review({ cardId: id, rating: 'easy', answer: '', result: null });
  assert.equal(target.get(id).reps, 2);
});
