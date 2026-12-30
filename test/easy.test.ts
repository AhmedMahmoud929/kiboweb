import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CheckResult, Rating } from '../lib/contract';
import { AppError } from '../lib/core/errors';
import { newSituations } from '../lib/core/situations';
import { createRefresher } from '../lib/refresher';
import { openStore } from '../lib/store';
import { groupBy, purposeOf, spansOf, sumOf, tokens } from '../lib/usage';
import { card, fake } from './helpers';

const verdict = (v: CheckResult['verdict']): CheckResult => ({ verdict: v, said: [], better: 'b', points: [], otherWord: null });
const fresh = ['Monday', 'Friday', 'June'].map((day, i) => ({ ...card.situations[i]!, ask: { native: 'صاحبك تعب قبل السفر.', target: `Your friend is ill. The trip was on ${day}.` }, answer: `Let's *postpone* the trip until ${day}.`, words: [{ target: 'trip', native: 'رحلة' }, { target: 'until', native: 'لحد' }] }));

function world() {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  store.restore('c', card);
  store.accept(['c']);
  const answer = (rating: Rating, v: CheckResult['verdict'] = 'correct') => { clock.now = Math.max(clock.now, store.get('c').due); store.review({ cardId: 'c', rating, answer: 'a', result: verdict(v) }); };
  return { clock, store, answer, easy: () => store.easyCards().length };
}
const settled = async (r: { busy: boolean }) => { while (r.busy) await new Promise((done) => setTimeout(done, 1)); };

test('a card is easy after three right answers in a row, without a fix and without "Hard"', () => {
  const { answer, easy } = world();
  answer('good'); answer('easy');
  assert.equal(easy(), 0);
  answer('good', 'fix');
  assert.equal(easy(), 0);
  answer('good'); answer('good'); answer('hard');
  assert.equal(easy(), 0);
  answer('good'); answer('good'); answer('easy');
  assert.equal(easy(), 1);
});

test('new situations replace the old ones and leave the schedule and the reviews alone', async () => {
  const { store, answer, easy, clock } = world();
  for (let i = 0; i < 3; i++) answer('good');
  const before = store.get('c');
  const { deps, calls } = fake({ new_situations: [{ situations: card.situations }, { situations: fresh }] });
  const refresher = createRefresher(store, () => deps);
  refresher.start();
  await settled(refresher);
  assert.equal(calls.length, 2, 'the old situations were refused');
  assert.match(JSON.stringify(calls[0]?.content), /<register>neutral</, 'the moments have to suit the tone of the word');
  const after = store.get('c');
  assert.deepEqual(after.data?.situations, fresh);
  assert.deepEqual({ ...after, data: null }, { ...before, data: null });
  assert.equal(after.data?.meaning.native, card.meaning.native);
  assert.equal(easy(), 0);
  clock.now = after.due;
  assert.equal(store.queue()[0]?.fresh, true);
  for (let i = 0; i < 3; i++) answer('easy');
  const [again] = store.easyCards();
  assert.deepEqual(again?.past, card.situations);
  await newSituations(deps.ai, { ...card, situations: again!.data.situations }, []).then(() => assert.fail(), (e) => assert.ok(e instanceof AppError));
});

test('a card that is due, or was changed meanwhile, keeps its situations', async () => {
  const { store, answer, easy, clock } = world();
  for (let i = 0; i < 3; i++) answer('good');
  const [easyCard] = store.easyCards();
  store.setData('c', { ...card, tip: 'mine' });
  store.setSituations(easyCard!, fresh);
  assert.deepEqual(store.get('c').data?.situations, card.situations);
  clock.now = store.get('c').due;
  assert.equal(easy(), 0);
});

test('when the AI is at its limit the card waits for the next time', async () => {
  const { store, answer, easy } = world();
  for (let i = 0; i < 3; i++) answer('good');
  const { deps } = fake({ new_situations: [new AppError('unavailable', 'x', 'limit'), { situations: fresh }] });
  const refresher = createRefresher(store, () => deps);
  refresher.start();
  await settled(refresher);
  assert.equal(easy(), 1);
  refresher.start();
  await settled(refresher);
  assert.equal(easy(), 0);
});

test('tokens add up by day, purpose and model, and a silent provider is not zero', () => {
  const { store, clock } = world();
  const use = (tool: string, input: number | null, cost: number | null = null) => store.addUsage({ provider: 'openrouter', model: 'm', tool, input, output: input === null ? null : 10, cost });
  use('plan_card', 100, 0.5); use('write_card', 200); use('check_sentence', null);
  clock.now += 86_400_000;
  use('check_sentence', 50);
  const { rows, today } = store.usage();
  assert.deepEqual(sumOf(rows), { calls: 4, silent: 1, input: 350, output: 30, cost: 0.5 });
  assert.deepEqual(groupBy(rows, purposeOf).map((g) => [g.key, g.sum.input]), [['Writing cards', 300], ['Checking sentences', 50]]);
  assert.deepEqual(spansOf(rows, today - 6, today).map((s) => s.tokens), [0, 0, 0, 0, 0, 320, 60]);
  assert.equal(spansOf(rows, today - 400, today).reduce((n, s) => n + s.tokens, 0), 380);
  assert.deepEqual([950, 1000, 12_440, 999_600, 1_250_000].map(tokens), ['950', '1K', '12.4K', '1M', '1.25M']);
});

test('formal and casual words from before get new kinds of questions, once', async () => {
  const { store, answer } = world();
  const before = card.situations.map(({ kind: _kind, ...s }) => s);
  store.setData('c', { ...card, situations: before, facts: { ...card.facts!, register: 'formal' } });
  store.restore('plain', { ...card, term: 'move', situations: before });
  store.restore('frame', { ...card, term: 'the thing about [x]', situations: before, facts: { ...card.facts!, register: 'formal' } });
  assert.equal(store.toneCards().length, 0, 'a card that is due may be on the screen');
  answer('good');
  store.restore('new', { ...card, term: 'later', facts: { ...card.facts!, register: 'formal' } });
  const { deps, calls } = fake({ new_situations: [{ situations: fresh }] });
  const refresher = createRefresher(store, () => deps);
  refresher.start();
  await settled(refresher);
  assert.deepEqual([store.get('c').data?.situations, calls.length], [fresh, 1]);
  assert.match(JSON.stringify(calls[0]?.content), /<register>formal</);
  refresher.start();
  await settled(refresher);
  assert.equal(calls.length, 1);
  assert.equal(store.toneCards().length, 0);
});
