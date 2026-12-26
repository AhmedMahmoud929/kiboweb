import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { CheckResult } from '../lib/contract';
import { BADGES, MEASURES, pickTasks } from '../lib/core/goals';
import { flameOf, streakOf } from '../lib/core/streak';
import { dayNumber, weekStart } from '../lib/days';
import { openStore } from '../lib/store';
import { card } from './helpers';

/** The days from 1 on, one letter each: x studied, X a big day, . missed. The last letter is today. */
const run = (text: string) => {
  const days = [...text];
  const of = (letters: string) => new Set(days.flatMap((d, i) => (letters.includes(d) ? [i + 1] : [])));
  const big = of('X');
  const s = streakOf(of('xX'), days.length, (day) => big.has(day));
  return { ...s, states: days.map((_, i) => s.stateOf(i + 1)[0]).join('') };
};
const x = (n: number) => 'x'.repeat(n);

test('a missed day is covered by a freeze, and one is earned every seven days', () => {
  assert.deepEqual([run('.').count, run('.').longest, run('x.').count, run('x.').states], [0, 0, 1, 'st'], 'today is not over');
  assert.deepEqual([run(x(6)).freezes, run(x(6)).nextFreeze, run(x(7)).freezes], [0, 1, 1]);
  const one = run(`${x(7)}..`);
  assert.deepEqual([one.count, one.frozen, one.freezes, one.states], [7, 1, 0, 'sssssssft']);
  assert.deepEqual([run(`${x(7)}.x`).count, run(`${x(7)}.x`).frozen], [8, 0]);
  assert.deepEqual([run(x(35)).freezes, run(x(35)).nextFreeze], [2, null], 'two are the most');
  assert.equal(run(x(140)).freezes, 5, 'five from day 100');
  assert.equal(run(`${x(14)}..x`).count, 15, 'two in a row are covered by two');
});

test('a lost streak comes back with one big day within three', () => {
  const lost = run(`${x(5)}..`);
  assert.deepEqual([lost.count, lost.longest, lost.lost], [0, 5, { count: 5, until: 9 }]);
  assert.deepEqual([run(`${x(5)}.X`).count, run(`${x(5)}.X`).states, run(`${x(5)}.X`).lost], [6, 'sssssfs', null]);
  assert.equal(run(`${x(5)}.xX`).count, 7, 'a small day first');
  assert.equal(run(`${x(5)}...X`).count, 6);
  assert.deepEqual([run(`${x(5)}....X`).count, run(`${x(5)}....X`).longest], [1, 5], 'too late');
  assert.equal(run('xx..').lost, null, 'too short to be worth it');
  assert.equal(run(`${x(7)}..X`).count, 8, 'also after its freezes were used');
});

test('the flame grows at 3, 7, 30 and 100 days', () => {
  assert.deepEqual([0, 1, 2, 3, 7, 29, 30, 99, 100].map(flameOf), [0, 1, 1, 2, 3, 3, 4, 4, 5]);
});

test('there are always three different tasks, and words are added only when few reviews wait', () => {
  for (let day = 0; day < 420; day++) for (const work of [0, 3, 8, 10, 11, 60]) for (const bits of [0, 1, 2, 4, 8, 15]) {
    const tasks = pickTasks({ day, work, speaks: Boolean(bits & 1), structures: Boolean(bits & 2), story: Boolean(bits & 4), talks: Boolean(bits & 8) });
    assert.equal(new Set(tasks.map((t) => t.kind)).size, 3);
    if (work > 10) assert.ok(!tasks.some((t) => t.kind === 'words' || t.kind === 'verbs'));
    const adds = tasks.some((t) => t.kind === 'words' || t.kind === 'verbs');
    if (!adds) for (const t of tasks) if (['reviews', 'clean', 'aloud'].includes(t.kind)) assert.ok(t.target <= work, `${t.kind} ${t.target} of ${work}`);
  }
});

const right: CheckResult = { verdict: 'correct', said: [], better: 'b', points: [], otherWord: null };

test('five reviews make the day, tasks fill up, and badges stay', () => {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  const ids = Array.from({ length: 60 }, (_, i) => {
    store.enqueue([{ text: `word${i}` }]);
    const made = store.takeQueued()!;
    store.setMade(made.id, { ...card, term: `word${i}`, pos: i % 2 ? 'phrasal verb' : 'adverb' });
    store.accept([made.id]);
    return made.id;
  });
  const { game } = store;
  assert.equal(game.goals().today.done, false);
  assert.deepEqual(game.goals().news.badges, ['words-10', 'words-50']);
  game.seen(game.goals().news);
  assert.deepEqual(game.goals().news.badges, [], 'told once');
  store.remove(ids[59]!);
  for (let i = 0; i < 15; i++) store.remove(ids[58 - i]!);
  assert.equal(game.goals().badges.find((b) => b.id === 'words-50')?.day, dayNumber(clock.now), 'a removed word does not take it back');

  const tasks = game.goals().tasks;
  for (let i = 0; i < 4; i++) store.review({ cardId: ids[i]!, rating: 'good', answer: 'a', result: right, aloud: i === 0 });
  assert.deepEqual([game.goals().today.done, game.streak().count], [false, 0]);
  store.review({ cardId: ids[4]!, rating: 'good', answer: 'a', result: null });
  assert.deepEqual([game.goals().today.done, game.streak().count, game.goals().news.day], [true, 1, true]);
  assert.deepEqual(game.goals().tasks.map((t) => [t.kind, t.target]), tasks.map((t) => [t.kind, t.target]), 'the tasks of a day stay');
  assert.equal(game.goals().tasks.find((t) => t.kind === 'reviews')?.now, 5);
  assert.equal(game.goals().tasks.find((t) => t.kind === 'clean')?.now ?? 4, 4);
  store.close();
});

test('study without a stop is one stretch until a pause of three minutes', () => {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  const study = (minutes: number) => { for (let i = 0; i < minutes * 4; i++) { clock.now += 15_000; store.tick(15); } };
  const focus = () => store.game.goals().badges.find((b) => b.id === 'focus-30')?.now;
  study(20);
  clock.now += 2 * 60_000;
  study(5);
  assert.equal(focus(), 25);
  clock.now += 5 * 60_000;
  study(12);
  assert.equal(focus(), 25, 'the longest one counts');
  study(18);
  assert.equal(focus(), 30);
  assert.ok(store.game.goals().news.badges.includes('focus-30'));
  store.close();
});

test('weeks start on Saturday, and badge ids are not repeated', () => {
  // Day 2 was Saturday 3 January 1970, so 100 is a Saturday.
  assert.deepEqual([weekStart(100), weekStart(106)], [100, 100]);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
});

test('goals someone chose replace the picked ones, today and every day', () => {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  const { game } = store;
  assert.equal(game.goals().tasks.length, 3);
  assert.equal(game.goals().mine, null);
  game.setMine([{ kind: 'minutes', target: 45 }, { kind: 'words', target: 2 }, { kind: 'reviews', target: 20 }]);
  assert.equal(store.settings().dailyMinutes, 45, 'study time is the plan in Settings');
  const now = () => game.goals().tasks.map((t) => [t.kind, t.now, t.target, t.asked]);
  assert.deepEqual(now(), [['minutes', 0, 45, 45], ['words', 0, 2, 2], ['reviews', 0, 0, 20]], 'nothing is due, so nothing can be reviewed');
  assert.equal(game.goals().news.tasks, false);

  const ids = ['one', 'two'].map((text) => {
    store.enqueue([{ text }]);
    const made = store.takeQueued()!;
    store.setMade(made.id, { ...card, term: text });
    store.accept([made.id]);
    return made.id;
  });
  assert.deepEqual(now().slice(1), [['words', 2, 2, 2], ['reviews', 0, 2, 20]]);
  for (const cardId of ids) store.review({ cardId, rating: 'good', answer: 'a', result: null });
  for (let i = 0; i < 45 * 4; i++) { clock.now += 15_000; store.tick(15); }
  assert.deepEqual(now(), [['minutes', 45, 45, 45], ['words', 2, 2, 2], ['reviews', 2, 2, 20]]);
  assert.equal(game.goals().news.tasks, true);

  store.saveSettings({ dailyMinutes: 60 });
  assert.deepEqual(now()[0], ['minutes', 45, 60, 60]);
  clock.now += 86_400_000;
  assert.deepEqual(now().map(([kind, done]) => [kind, done]), [['minutes', 0], ['words', 0], ['reviews', 0]], 'they start again');
  game.setMine(null, 10);
  assert.deepEqual([game.goals().mine, game.goals().tasks.length, store.settings().dailyMinutes], [null, 3, 10]);
  store.close();
});

test('goals with nothing to do are not a finished day', () => {
  const store = openStore(':memory:');
  store.game.setMine([{ kind: 'reviews', target: 20 }]);
  assert.equal(store.game.goals().news.tasks, false);
  assert.ok(!store.game.goals().offers.includes('story'), 'no stories yet');
  store.close();
});

test('every badge has its drawing, and more is needed for each next one of a kind', () => {
  const dir = new URL('../public/badges/', import.meta.url);
  assert.deepEqual(readdirSync(dir).sort(), BADGES.map((b) => `${b.id}.svg`).sort());
  for (const of of MEASURES) {
    const needs = BADGES.filter((b) => b.of === of).map((b) => b.need);
    assert.ok(needs.length > 0 && needs.every((n, i) => i === 0 || n > needs[i - 1]!), of);
  }
  assert.equal(new Set(BADGES.map((b) => b.name)).size, BADGES.length);
});

test('episodes, shadowing, right answers and remembered words are counted for badges', () => {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  store.enqueue([{ text: 'word' }]);
  const { id } = store.takeQueued()!;
  store.setMade(id, card);
  store.accept([id]);
  const now = (of: string) => { const { badges } = store.game.goals(); return badges.find((b) => b.id.startsWith(`${of}-`))?.now; };
  assert.deepEqual(['episodes', 'shadowed', 'known', 'clean'].map(now), [0, 0, 0, 0]);
  for (let i = 0; i < 10; i++) store.game.count('shadowed');
  assert.equal(now('shadowed'), 10);
  assert.ok(store.game.goals().news.badges.includes('shadowed-10'));
  for (let i = 0; i < 8 && !now('known'); i++) { store.review({ cardId: id, rating: 'easy', answer: 'a', result: right }); clock.now += 40 * 86_400_000; }
  assert.equal(now('known'), 1);
  assert.ok(Number(now('clean')) >= 1);
  store.close();
});
