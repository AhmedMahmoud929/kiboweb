import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { CheckResult } from '../lib/contract';
import { AppError } from '../lib/core/errors';
import { finishDay, paceOf, weekStart } from '../lib/days';
import { createMaker } from '../lib/maker';
import { createFacts } from '../lib/facts';
import { createPhotoFinder } from '../lib/photo-finder';
import { openStore } from '../lib/store';
import { card, fake, plan, written } from './helpers';

const right: CheckResult = { verdict: 'correct', said: [], better: 'b', points: [], otherWord: null };
const DAY = 86_400_000;

function world() {
  const clock = { now: new Date(2026, 11, 20, 12).getTime() };
  const store = openStore(':memory:', () => clock.now);
  const learn = (text = 'postpone') => {
    store.enqueue([{ text }]);
    const made = store.takeQueued();
    assert.ok(made);
    store.setMade(made.id, { ...card, term: text });
    store.accept([made.id]);
    return made.id;
  };
  return { clock, store, learn };
}

test('words go from waiting to made to learning', () => {
  const { store } = world();
  assert.equal(store.enqueue([{ text: 'postpone' }, { text: 'To Postpone.' }, { text: 'hinder', context: 'It hindered us.' }]), 2);
  const first = store.takeQueued();
  assert.equal(first?.input, 'postpone');
  store.accept([first.id]);
  assert.equal(store.words().length, 0, 'not made yet');
  store.setMade(first.id, card);
  assert.deepEqual([store.isKnown('postpone', 'other'), store.isKnown('postpone', first.id)], [true, false]);
  const second = store.takeQueued();
  assert.equal(second?.context, 'It hindered us.');
  assert.equal(store.takeQueued(), null);
  store.setFailed(second.id, 'not_found', 'hindrance');
  assert.throws(() => store.retry(second.id, 'postpone'), { code: 'bad_request' });
  store.retry(second.id, 'hindrance');
  assert.deepEqual(store.batch().map((c) => [c.status, c.input]), [['draft', 'postpone'], ['queued', 'hindrance']]);
  store.accept([first.id]);
  assert.equal(store.find('postponed')?.id, first.id);
  assert.equal(store.enqueue([{ text: 'postpone' }]), 0);
  store.remove(first.id);
  assert.throws(() => store.get(first.id), { code: 'not_found' });
  store.restore(first.id, card);
  assert.equal(store.get(first.id).status, 'draft');
});

test('a review moves the card to the date on the button, and hides the word from then on', () => {
  const { store, learn, clock } = world();
  const id = learn();
  const [item] = store.queue();
  assert.ok(item);
  assert.deepEqual([item.situation, item.hidden], [0, false]);
  assert.ok(item.next.hard <= item.next.good && item.next.good < item.next.easy);
  assert.ok(item.next.again >= clock.now + DAY, 'not again today');
  assert.deepEqual(store.review({ cardId: id, rating: 'good', answer: 'a', result: right }), { due: item.next.good, left: 0 });
  assert.equal(store.queue().length, 0);
  assert.deepEqual(store.lastReview(id), { at: clock.now, rating: 'good' });
  clock.now = item.next.good;
  assert.deepEqual([store.queue()[0]?.situation, store.queue()[0]?.hidden], [1, true]);
});

test('everything due is asked, new words last, and finishing it keeps the streak', () => {
  const { store, learn, clock } = world();
  const old = learn('old');
  store.review({ cardId: old, rating: 'hard', answer: 'a', result: null });
  clock.now += 3 * DAY;
  for (const w of ['one', 'two', 'three']) learn(w);
  const queue = store.queue();
  assert.deepEqual(queue.map((q) => q.data.term), ['old', 'one', 'two', 'three']);
  assert.deepEqual([store.counts().due, store.counts().fresh], [4, 3]);
  const lefts = queue.map((q) => store.review({ cardId: q.id, rating: 'good', answer: 'a', result: right }).left);
  assert.deepEqual(lefts, [3, 2, 1, 0]);
  assert.equal(store.progress().today.state, 'studied');
});

test('time on the site cannot be counted twice, and other study adds up', () => {
  const { store, clock } = world();
  store.tick(30);
  store.tick(30);
  clock.now += 20_000;
  store.tick(60);
  assert.equal(store.progress().hours * 3600, 50);
  const id = store.log('watching', 5);
  assert.equal(store.progress().streak.count, 0);
  store.changeLog(id, 45);
  assert.equal(store.progress().streak.count, 1);
  assert.deepEqual(store.progress().log.map((l) => [l.kind, l.minutes]), [['watching', 45], ['site', 1]]);
  store.unlog(id);
  assert.equal(store.progress().streak.count, 0);
});

test('a new goal after a reached one starts from zero', () => {
  const { store } = world();
  store.log('lesson', 120);
  store.saveSettings({ goal: 'C1' });
  assert.equal(store.progress().hours, 2);
  store.saveSettings({ goalHours: 2 });
  store.saveSettings({ goal: 'C2', goalHours: 100 });
  assert.equal(store.progress().hours, 0);
});

test('pace and finish date', () => {
  assert.equal(paceOf(new Map(), 100), null);
  assert.equal(paceOf(new Map([[98, 90]]), 101), null, 'less than a week');
  assert.equal(paceOf(new Map([[96, 60], [100, 60]]), 103), 120, 'seven days without a full week');
  assert.equal(paceOf(new Map([[93, 60], [100, 600]]), 103), 60, 'this week is not over');
  assert.equal(paceOf(new Map([[1, 900], [80, 60], [99, 60]]), 103), 30, 'the last four full weeks');
  assert.equal(finishDay(600, 60, 0), 70);
  assert.equal(finishDay(0, null, 5), 5);
  assert.equal(finishDay(10, 0, 5), null);
});

async function run(w: ReturnType<typeof fake>, store: ReturnType<typeof world>['store']) {
  const maker = createMaker(store, () => w.deps);
  maker.start();
  maker.start();
  while (maker.busy) await new Promise((done) => setTimeout(done, 5));
  return maker;
}

test('the maker works through the list and keeps going after one bad word', async () => {
  const { store } = world();
  store.enqueue([{ text: 'broken' }, { text: 'postpone' }]);
  const w = fake({ plan_card: [plan], write_card: [written] }, false);
  const { ai } = w.deps;
  w.deps.ai = (call) => (JSON.stringify(call.content).includes('broken') ? Promise.reject(new AppError('unavailable', 'x', 'bad_reply')) : ai(call));
  const maker = await run(w, store);
  assert.deepEqual(maker.batch('claude-code').cards.map((c) => [c.status, c.error]), [['failed', 'unavailable'], ['draft', null]]);
  assert.equal(maker.batch('claude-code').stopped, null);
});

test('when the AI stops answering the rest waits', async () => {
  const { store } = world();
  store.enqueue([{ text: 'one' }, { text: 'two' }, { text: 'three' }]);
  const maker = await run(fake({ plan_card: [new AppError('unavailable', 'x', 'limit')] }), store);
  const batch = maker.batch('claude-code');
  assert.deepEqual(batch.cards.map((c) => c.status), ['queued', 'queued', 'queued']);
  assert.deepEqual(batch.stopped, { reason: 'limit', provider: 'claude-code' });
});

test('a file from the first version opens, and its words are made again', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'kiboweb-')), 'kiboweb.db');
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE cards (id TEXT PRIMARY KEY, input TEXT NOT NULL, context TEXT, status TEXT NOT NULL, error TEXT, detail TEXT, corrected TEXT, term TEXT, data TEXT, fsrs TEXT NOT NULL, due INTEGER NOT NULL, reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, last_verdict TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE reviews (id INTEGER PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE, at INTEGER NOT NULL, rating TEXT NOT NULL, verdict TEXT, answer TEXT NOT NULL, result TEXT, base TEXT NOT NULL);
    CREATE TABLE activity (id INTEGER PRIMARY KEY, day INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, seconds INTEGER NOT NULL);
    CREATE TABLE done_days (day INTEGER PRIMARY KEY);
    CREATE TABLE photo_searches (q TEXT PRIMARY KEY, photos TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO kv VALUES ('settings', '{"level":"A2","startHours":0,"slowVoice":false}');
    INSERT INTO cards (id, input, status, term, data, fsrs, due, created_at) VALUES ('a', 'refund', 'active', 'refund', '{"term":"refund"}', '{}', 0, 0);
    PRAGMA user_version = 1;`);
  old.close();
  const store = openStore(file);
  assert.equal(store.settings().level, 'A2');
  assert.equal(store.setup(), 'intro');
  assert.deepEqual(store.batch().map((c) => [c.input, c.status]), [['refund', 'queued']]);
  store.close();
});

test('cards made before there were other languages stay as they are', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'kiboweb-')), 'kiboweb.db');
  openStore(file).close();
  const old = new DatabaseSync(file);
  // Back to the tables and the names of version 2.
  const { learning: _l, native: _n, ...rest } = { ...card, tip: 'قول "ar": عادي' };
  const data = JSON.stringify(rest).replaceAll('"native":', '"ar":').replaceAll('"target":', '"en":');
  old.exec(`DROP TABLE songs; DROP TABLE slips; DROP TABLE talk_rounds; DROP TABLE talks; DROP TABLE episodes; DROP TABLE days; DROP TABLE badges; DROP TABLE chapters; DROP TABLE stories; DROP TABLE usage; DELETE FROM kv; ALTER TABLE cards DROP COLUMN fresh_from; ALTER TABLE cards DROP COLUMN past; DROP TABLE structures; DROP TABLE texts; ALTER TABLE cards DROP COLUMN sure; ALTER TABLE cards DROP COLUMN learning; ALTER TABLE activity DROP COLUMN learning; ALTER TABLE cards DROP COLUMN paused; ALTER TABLE activity DROP COLUMN late; DROP TABLE lookups;
    CREATE TABLE lookups (word TEXT NOT NULL, sentence TEXT NOT NULL, term TEXT NOT NULL, ar TEXT NOT NULL, PRIMARY KEY (word, sentence));
    INSERT INTO kv VALUES ('setup', 'goal'); PRAGMA user_version = 2;`);
  old.prepare("INSERT INTO cards (id, input, status, term, data, fsrs, due, created_at) VALUES ('a', 'postpone', 'active', 'postpone', ?, '{}', 0, 0)").run(data);
  old.close();
  const store = openStore(file);
  assert.deepEqual(store.get('a').data, { ...card, tip: 'قول "ar": عادي' });
  assert.equal(store.words().length, 1);
  assert.equal(store.setup(), 'intro', 'the first run starts with its new steps');
  store.close();
});

test('data from the branch that added the shows first gets the columns it misses', () => {
  const columns = (file: string, table: string) => { const db = new DatabaseSync(file); const names = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => String(c.name)); db.close(); return names; };
  const fresh = join(mkdtempSync(join(tmpdir(), 'kiboweb-')), 'kiboweb.db');
  openStore(fresh).close();
  for (const [version, sql] of [
    // There version 15 was the series of an episode, and tapped words had no type yet.
    [15, 'ALTER TABLE lookups DROP COLUMN pos; ALTER TABLE lookups DROP COLUMN cefr; ALTER TABLE lookups DROP COLUMN topic'],
    // Here it was the other way round.
    [15, 'ALTER TABLE episodes DROP COLUMN series'],
    [16, ''],
  ] as const) {
    const file = join(mkdtempSync(join(tmpdir(), 'kiboweb-')), 'kiboweb.db');
    const first = openStore(file);
    first.enqueue([{ text: 'postpone' }]);
    first.close();
    const old = new DatabaseSync(file);
    old.exec(`${sql}; DROP TABLE songs; PRAGMA user_version = ${version}`);
    old.close();
    const store = openStore(file);
    assert.deepEqual(store.batch().map((c) => c.input), ['postpone']);
    store.putLookup('ar', 'put', 'Put it off.', 'put off', 'to delay', { pos: 'verb', worth: { verdict: 'learn', why: 'ok', instead: null } });
    assert.equal(store.getLookup('ar', 'put', 'Put it off.')?.pos, 'verb');
    assert.match(store.getLookup('ar', 'put', 'Put it off.')?.worth ?? '', /"learn"/);
    store.close();
    for (const table of ['lookups', 'episodes']) assert.deepEqual(new Set(columns(file, table)), new Set(columns(fresh, table)));
  }
});

test('every card gets a picture: a photo, or a drawing when none fits', async () => {
  const { store, learn } = world();
  const image = { url: '/api/photos/a.jpg', alt: '', credit: '', page: '' };
  const [bare, second, chosen] = [learn('postpone'), learn('hinder'), learn('refund')];
  store.setData(chosen, { ...card, term: 'refund', image });
  assert.equal(store.withoutPhoto().length, 2);
  const searches = { queries: ['a', 'b', 'c'], emoji: ['📅'] };
  const w = fake({ photo_searches: [searches], pick_photo: [{ choice: 1 }, { choice: 0 }] });
  const finder = createPhotoFinder(store, () => w.deps);
  const done = async (f = finder) => { while (f.state('claude-code').left) await new Promise((go) => setTimeout(go, 5)); return f.state('claude-code'); };
  finder.start();
  finder.start();
  assert.deepEqual(await done(), { missing: 0, drawn: 1, total: 2, left: 0, found: 2, drew: 1, problem: null });
  assert.deepEqual(store.get(bare).data, { ...card, image: { url: '/api/photos/x.jpg', alt: 'a-1', credit: 'ann, Pixabay', page: 'https://pixabay.com/a-1' }, queries: ['a', 'b', 'c'] });
  assert.equal(store.addPhoto(chosen, { image, queries: [] }), false, 'a chosen photo stays');
  assert.equal(store.get(second).data?.image?.url, '/api/photos/drawn.svg');

  finder.start();
  assert.equal((await done()).total, 0, 'a drawing is only changed when the learner asks');
  const better = createPhotoFinder(store, () => fake({ photo_searches: [searches], pick_photo: [{ choice: 1 }] }).deps);
  better.start(true);
  assert.deepEqual([(await done(better)).drawn, store.get(second).data?.image?.url], [0, '/api/photos/x.jpg']);
  learn('soaked');

  const limited = createPhotoFinder(store, () => fake({ photo_searches: [new AppError('unavailable', 'x', 'limit')] }).deps);
  limited.start();
  await new Promise((go) => setTimeout(go, 20));
  assert.match(limited.state('codex').problem?.title ?? '', /Codex|ChatGPT/);

  const offline = fake({ photo_searches: [searches] });
  const [site] = offline.deps.photos;
  if (site) site.search = async () => { throw new AppError('unavailable'); };
  const cut = createPhotoFinder(store, () => offline.deps);
  cut.start();
  await new Promise((go) => setTimeout(go, 20));
  assert.match(cut.state('codex').problem?.title ?? '', /photo sites/);
  assert.equal(store.withoutPhoto().length, 1, 'without the internet nothing is drawn, so it is looked for later');
});

test('the facts of old cards are filled in, and words that were left out do not loop', async () => {
  const { store, learn } = world();
  const { facts: _none, ...old } = card;
  const ids = ['postpone', 'hinder', '[x] comes down to [y]'].map((term) => { const id = learn(term); store.setData(id, { ...old, term }); return id; });
  const w = fake({ describe_words: [{ words: [{ number: 1, ...written.facts }, { number: 9, ...written.facts }] }] });
  await createFacts(store, () => w.deps).start();
  assert.equal(w.calls.length, 1);
  assert.deepEqual(ids.map((id) => store.get(id).data?.facts?.type), ['verb', undefined, undefined]);
});

test('today knows how many cards were reviewed', () => {
  const { store, learn, clock } = world();
  const id = learn('postpone');
  learn('hinder');
  assert.equal(store.counts().done, 0);
  store.review({ cardId: id, rating: 'easy', answer: 'a', result: right });
  assert.deepEqual([store.counts().due, store.counts().done], [1, 1]);
  clock.now += DAY;
  assert.equal(store.counts().done, 0);
});

test('a new card that is not worth learning can be made for the word people say instead', () => {
  const { store, learn } = world();
  const cool = learn('cool');
  store.enqueue([{ text: 'groovy' }]);
  const [groovy] = store.batch();
  assert.ok(groovy);
  store.setMade(groovy.id, { ...card, term: 'groovy', example: 'What a *groovy* party!', worth: { verdict: 'skip', why: 'قديمة', instead: 'cool' } });
  assert.throws(() => store.swap(groovy.id), /already have/);
  store.remove(cool);
  store.swap(groovy.id);
  const [now] = store.batch();
  assert.deepEqual([now?.input, now?.context, now?.status, now?.sure, now?.data], ['cool', 'What a cool party!', 'queued', true, null]);
});

test('the study of today counts every kind, beside the plan', () => {
  const { store, clock } = world();
  store.saveSettings({ dailyMinutes: 120, goalHours: 200 });
  assert.equal(store.studyToday().seconds, 0);
  clock.now += 30_000;
  store.tick(30);
  store.log('watching', 20);
  store.log('watching', 45, true);
  assert.deepEqual({ ...store.studyToday(), day: 0 }, { day: 0, seconds: 20 * 60 + 30, plan: 120, total: 65 * 60 + 30, goalHours: 200 }, 'yesterday is only in the total');
  store.saveSettings({ learning: 'de' });
  assert.equal(store.studyToday().seconds, 20 * 60 + 30, 'another language is study too');
  assert.equal(store.studyToday().total, 0, 'but the hours goal is of one language');
  clock.now += DAY;
  assert.equal(store.studyToday().seconds, 0);
});
