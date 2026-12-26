import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCard, type CardJob, type Progress } from '../lib/core/card';
import { AppError } from '../lib/core/errors';
import { card, fake, plan, written } from './helpers';

const job = (extra: Partial<CardJob> = {}): CardJob => ({ text: 'Postpone', context: null, sure: false, learning: 'en', native: 'arz', level: 'B1', isKnown: () => false, onProgress: () => {}, ...extra });

test('plans, picks a photo, then writes about it', async () => {
  const w = fake({ plan_card: [plan], pick_photo: [{ choice: 2 }], write_card: [written] });
  const made = await makeCard(w.deps, job());
  assert.deepEqual(w.calls.map((c) => [c.toolName, c.job]), [['plan_card', 'photo'], ['pick_photo', 'photo'], ['write_card', 'write']]);
  assert.equal(w.calls[2]?.content.filter((c) => c.type === 'image').length, 1);
  assert.deepEqual(w.saved, ['l/empty stadium-1']);
  assert.deepEqual(made, { status: 'ok', card: { ...card, image: { url: '/api/photos/x.jpg', alt: 'empty stadium-1', credit: 'ann, Pixabay', page: 'https://pixabay.com/empty stadium-1' } } });
});

test('no photo that fits, no key, or a failed download still gives a card', async () => {
  const none = fake({ plan_card: [plan], pick_photo: [{ choice: 0 }], write_card: [written] });
  assert.deepEqual(await makeCard(none.deps, job()), { status: 'ok', card });
  assert.equal(none.calls.filter((c) => c.toolName === 'pick_photo').length, 1, 'all scenes are offered together');
  const noKey = fake({ plan_card: [plan], write_card: [written] }, false);
  assert.equal((await makeCard(noKey.deps, job())).status, 'ok');
  const broken = fake({ plan_card: [plan], pick_photo: [{ choice: 1 }], write_card: [written] });
  broken.deps.savePhoto = async () => { throw new AppError('unavailable'); };
  assert.deepEqual(await makeCard(broken.deps, job()), { status: 'ok', card });
});

test('a word that does not exist, and one the learner has', async () => {
  const unknown = fake({ plan_card: [{ ...plan, known: false, suggestion: 'Postpone', queries: [], backupQueries: [] }] });
  assert.deepEqual(await makeCard(unknown.deps, job({ text: 'postpwn' })), { status: 'not_found', suggestion: 'postpone' });
  const repeat = fake({ plan_card: [plan] });
  assert.deepEqual(await makeCard(repeat.deps, job({ text: 'postponed', isKnown: (t) => t === 'postpone' })), { status: 'duplicate', term: 'postpone' });
  assert.equal(repeat.calls.length, 1);
});

test('a word its learner is sure about is not refused', async () => {
  const w = fake({ plan_card: [{ ...plan, known: false, suggestion: 'coast by', queries: [], backupQueries: [] }, { ...plan, term: 'coast past' }], write_card: [written] }, false);
  assert.equal((await makeCard(w.deps, job({ text: 'coast past', sure: true, isKnown: () => true }))).status, 'duplicate', 'the second plan is used');
  assert.match(JSON.stringify(w.calls[0]?.content), /known is true/);
});

test('tells how far it is, and shows the photo while the card is written', async () => {
  const seen: Progress[] = [];
  await makeCard(fake({ plan_card: [plan], pick_photo: [{ choice: 1 }], write_card: [written] }).deps, job({ onProgress: (p) => void seen.push(p) }));
  assert.deepEqual(seen, [{ stage: 'read' }, { stage: 'photo' }, { stage: 'write' }, { stage: 'write', photo: '/api/photos/x.jpg' }]);
});

test('a bad card is sent back once with the reasons, then given up', async () => {
  const [first, ...rest] = written.situations;
  const reveals = { ...written, situations: [{ ...first, task: 'قول postpone لمديرك.' }, ...rest] };
  const fixed = fake({ plan_card: [plan], write_card: [reveals, written] }, false);
  assert.equal((await makeCard(fixed.deps, job())).status, 'ok');
  assert.match(JSON.stringify(fixed.calls.at(-1)?.content), /situations\[0\]\.task must not contain/);
  const never = fake({ plan_card: [plan], write_card: [reveals] }, false);
  await assert.rejects(makeCard(never.deps, job()), { code: 'unavailable', message: /stayed invalid/ });
});
