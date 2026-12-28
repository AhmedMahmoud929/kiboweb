import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CheckResult } from '../lib/contract';
import { shareOf, type Cards } from '../lib/core/limits';
import { openStore } from '../lib/store';
import { card } from './helpers';

const DAY = 86_400_000;
const right: CheckResult = { verdict: 'correct', said: [], better: 'b', points: [], otherWord: null };
const none: Cards = { new: 0, reviews: 0 };
const cards = (fresh: number, reviews: number): Cards => ({ new: fresh, reviews });

function world(limits: { newPerDay: number; reviewsPerDay: number }) {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  store.saveSettings(limits);
  let n = 0;
  const add = (many: number) => {
    for (let i = 0; i < many; i++) {
      // Letters only, so that no two words are read as the same one.
      const text = `word${String.fromCharCode(97 + (n % 26), 97 + Math.floor(n++ / 26))}`;
      store.enqueue([{ text }]);
      const made = store.takeQueued();
      assert.ok(made);
      store.setMade(made.id, { ...card, term: text });
      store.accept([made.id]);
    }
  };
  const answer = () => { const [first] = store.queue(); assert.ok(first); store.review({ cardId: first.id, rating: 'good', answer: 'a', result: right }); return first.id; };
  const kinds = () => { const ids = store.queue().map((q) => store.get(q.id).reps > 0); return cards(ids.filter((r) => !r).length, ids.filter(Boolean).length); };
  return { clock, store, add, answer, kinds };
}

test('the rules are those of Anki', () => {
  const share = (limit: Cards, done: Cards, waiting: Cards, more = none) => shareOf({ limit, more, done, waiting }).today;
  assert.deepEqual(share(cards(20, 200), none, cards(50, 30)), cards(20, 30));
  assert.deepEqual(share(cards(20, 200), none, cards(50, 190)), cards(10, 190), 'a new word counts as a review');
  assert.deepEqual(share(cards(20, 200), none, cards(50, 300)), cards(0, 200), 'reviews go first');
  assert.deepEqual(share(cards(20, 200), cards(5, 100), cards(50, 300)), cards(0, 95));
  assert.deepEqual(share(cards(20, 200), cards(20, 10), cards(50, 0)), none);
  assert.deepEqual(share(cards(5, 10), cards(9, 9), cards(5, 5)), none, 'a limit that was made smaller');
  assert.deepEqual(share(cards(20, 200), cards(0, 200), cards(50, 0), cards(10, 0)), cards(10, 0), 'more new words after a full day of reviews');
  assert.deepEqual(shareOf({ limit: cards(0, 0), more: none, done: none, waiting: cards(3, 4) }).held, cards(3, 4));
});

test('a day brings the new words of the limit, and the rest come later', () => {
  const { clock, store, add, answer, kinds } = world({ newPerDay: 3, reviewsPerDay: 200 });
  add(8);
  assert.deepEqual([kinds(), store.counts().due, store.counts().held], [cards(3, 0), 3, cards(5, 0)]);
  const id = answer();
  assert.deepEqual([kinds(), store.counts().due], [cards(2, 0), 2], 'not topped up');
  store.undoReview(id);
  assert.equal(store.queue().length, 3, 'undo gives the place back');
  answer(); answer(); answer();
  assert.deepEqual([store.queue().length, store.counts().done, store.counts().held.new], [0, 3, 5]);
  clock.now += DAY;
  assert.equal(kinds().new, 3, 'no more than the limit');
});

test('late reviews over the limit wait, and no new word comes with them', () => {
  const { clock, store, add, answer, kinds } = world({ newPerDay: 10, reviewsPerDay: 100 });
  add(6);
  for (let i = 0; i < 6; i++) answer();
  clock.now += 60 * DAY;
  add(2);
  store.saveSettings({ reviewsPerDay: 4 });
  assert.deepEqual([kinds(), store.counts().held, store.counts().tomorrow], [cards(0, 4), cards(2, 2), 4]);
  for (let i = 0; i < 4; i++) answer();
  assert.equal(store.queue().length, 0);
});

test('more for today is only for today, and only for its language', () => {
  const { clock, store, add, answer, kinds } = world({ newPerDay: 2, reviewsPerDay: 2 });
  add(9);
  answer(); answer();
  assert.equal(store.queue().length, 0);
  store.addToToday(cards(3, 0));
  assert.deepEqual(kinds(), cards(3, 0));
  store.profiles.create('de', { native: 'arz', home: 'arz', level: 'A1', goal: 'A2', goalHours: 100 });
  assert.deepEqual([store.settings().newPerDay, store.settings().reviewsPerDay], [20, 200], 'a new language starts with the usual limits');
  add(30);
  assert.equal(store.queue().length, 20);
  store.saveSettings({ learning: 'en' });
  assert.deepEqual([store.settings().newPerDay, store.queue().length], [2, 3]);
  clock.now += DAY;
  assert.equal(store.queue().length, 2);
});

test('one word can be practised over the limit', () => {
  const { store, add } = world({ newPerDay: 0, reviewsPerDay: 0 });
  add(1);
  assert.equal(store.queue().length, 0);
  assert.equal(store.queueOf(store.words()[0]!.id).length, 1);
});

test('the cards of today are counted by kind, as Anki does', () => {
  const { clock, store, add } = world({ newPerDay: 2, reviewsPerDay: 200 });
  const kinds = () => { const { fresh, relearn, due } = store.counts(); return [fresh, relearn, due - fresh - relearn]; };
  const grade = (rating: 'again' | 'good') => { const [first] = store.queue(); assert.ok(first); store.review({ cardId: first.id, rating, answer: 'a', result: right }); return first.id; };
  add(2);
  assert.deepEqual(kinds(), [2, 0, 0]);
  grade('again'); grade('good');
  assert.deepEqual(kinds(), [0, 0, 0], 'a forgotten card is back tomorrow');
  clock.now += 60 * DAY;
  add(5);
  assert.deepEqual(kinds(), [2, 1, 1]);
  assert.deepEqual(store.queue().map((q) => q.kind).toSorted(), ['due', 'learn', 'new', 'new'], 'the session has the same');
  store.saveSettings({ reviewsPerDay: 1 });
  assert.deepEqual(kinds(), [0, 1, 0], 'only what the limit lets through');
  store.saveSettings({ reviewsPerDay: 200 });
  clock.now += DAY;
  const id = grade('good');
  assert.deepEqual(kinds(), [2, 0, 1], 'remembered, so no longer in Learn');
  store.undoReview(id);
  assert.deepEqual(kinds(), [2, 1, 1]);
});
