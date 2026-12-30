import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPractice } from '../lib/core/check';
import { AppError } from '../lib/core/errors';
import { frameKey, markFrame, marksFrame, revealsFrame } from '../lib/core/frame';
import { firstLetters, sentenceStart } from '../lib/core/hints';
import { findStructures, judgeStructures, writeLesson } from '../lib/core/structures';
import { cleanTranscript } from '../lib/core/transcript';
import { openStore } from '../lib/store';
import { createStructures } from '../lib/structures';
import { fake } from './helpers';

const frame = 'The thing about [topic] is that [what you think]';
const text = 'so the thing about building products is that nobody tells you when you are done. In the end it comes down to trust.';
const line = 'The thing about building products is that nobody tells you when you are done.';
const found = { title: 'Building products', level: 'B2', structures: [{ frame, line, gloss: 'main point' }, { frame: '[something] comes down to [what matters]', line: 'In the end it comes down to trust.', gloss: 'what matters' }] };
const answer = '*The thing about* remote work *is that* nobody sees you.';
const situation = { ask: { native: 'صاحبك فاكر إن الشغل من البيت سهل.', target: 'Your friend thinks working at home is easy. Answer.' }, task: 'رد عليه.', answer, words: [{ target: 'remote work', native: 'الشغل من البيت' }, { target: 'nobody', native: 'محدش' }] };
const taught = {
  short: { native: 'المشكلة إن', target: 'the point is' }, meaning: { native: 'بتقدّم رأيك في حاجة', target: 'to give your main point' },
  situations: [situation, situation, situation], when: 'لما تقول رأيك.', how: 'بعد that جملة كاملة.', trap: null, examples: [answer, '*The thing about* cats *is that* they sleep a lot.'],
  levelUp: null, starts: ['The thing about remote work is that…', 'The thing about cats is that'],
  cefr: 'B2', worth: { verdict: 'learn', why: 'بتتقال كل يوم في الكلام.', instead: '[x] is that [y]' },
};
const job = { frame, line, gloss: 'main point', level: 'B1', learning: 'en', native: 'arz' } as const;

test('finds and marks the fixed words of a structure', () => {
  assert.equal(markFrame('The things about work is that it ends.', frame, 'en'), '*The things about* work *is that* it ends.');
  assert.equal(markFrame('It came down to luck.', '[x] comes down to [y]', 'en'), null, 'an irregular past is not known from its third person');
  assert.equal(markFrame('It is that thing about work.', frame, 'en'), null, 'the order counts');
  assert.ok(marksFrame('*It is not that* I am lazy, *it is more that* I am tired.', "It's not that [a], it's more that [b]", 'en'));
  assert.ok(!marksFrame('I like *remote work*.', frame, 'en'));
  assert.ok(revealsFrame('Say the thing about work.', frame, 'en'));
  assert.equal(frameKey(frame), frameKey('the thing about [x] is that [y].'));
});

test('hints of a structure keep its slots, and never show the words whole', () => {
  assert.equal(firstLetters('be keen on [x]').map((c) => (c.kind === 'hidden' ? '·' : c.char)).join(''), 'b· k··· o· …');
  assert.equal(sentenceStart(answer), 'remote work … nobody sees you');
});

test('takes the times out of transcripts', () => {
  assert.equal(cleanTranscript('1\n00:00:01,000 --> 00:00:03,000\n<i>Hello there.</i>\n\n2\n00:00:03,000 --> 00:00:05,000\nHow are you?'), 'Hello there.\n\nHow are you?');
  assert.equal(cleanTranscript('WEBVTT\nKind: captions\n\n00:01.000 --> 00:02.000 align:start\nHi\nHi\n[Music]'), 'Hi');
  assert.equal(cleanTranscript('0:00\nso today\n0:05 we talk\n1:02:10\nat 5:30 sharp\n2019 was good'), 'so today\nwe talk\n\nat 5:30 sharp\n2019 was good');
  assert.equal(cleanTranscript('0:15 15 seconds so we start'), 'so we start');
});

test('keeps what is in the text and leaves out what the learner has', async () => {
  const w = fake({ find_structures: [found] });
  const got = await findStructures(w.ai, { text, has: ['the thing about [x] is that [y]'], level: 'B1', learning: 'en' });
  assert.deepEqual(got.structures.map((s) => s.frame), ['[something] comes down to [what matters]']);
  assert.deepEqual(got.known, ['the thing about [x] is that [y]']);
  const invented = { ...found, structures: [found.structures[0], { ...found.structures[1], line: 'It all comes down to money.' }, { frame: 'trust', line: 'trust', gloss: 'x' }] };
  const twice = fake({ find_structures: [invented] });
  assert.deepEqual((await findStructures(twice.ai, { text, has: [], level: 'B1', learning: 'en' })).structures.map((s) => s.frame), [frame]);
  assert.match(JSON.stringify(twice.calls[1]?.content), /word for word/);
});

test('a lesson has a card for the reviews, and a bad one is sent back', async () => {
  const w = fake({ teach_structure: [{ ...taught, examples: ['I like *remote work*.', answer] }, taught] });
  const lesson = await writeLesson(w.ai, job);
  assert.match(JSON.stringify(w.calls[1]?.content), /example must mark/);
  assert.equal(lesson.card.term, frame);
  assert.equal(lesson.line, '*The thing about* building products *is that* nobody tells you when you are done.');
  assert.deepEqual(lesson.starts, ['The thing about remote work is that', 'The thing about cats is that']);
});

test('a structure has a level and a verdict, and only another structure takes its place', async () => {
  const lesson = await writeLesson(fake({ teach_structure: [taught] }).ai, job);
  assert.deepEqual([lesson.cefr, lesson.worth?.verdict, lesson.worth?.instead], ['B2', 'learn', null]);
  const why = 'قديمة ومحدش بيقولها دلوقتي.';
  const old = (number: number, instead: string, said = why) => ({ number, cefr: 'C1', worth: { verdict: 'skip', why: said, instead } });
  const w = fake({ judge_structures: [{ structures: [old(1, 'I wish [x]'), old(2, 'maybe'), old(3, 'x [y]', 'Nobody says it.'), old(9, 'x [y]')] }] });
  const got = await judgeStructures(w.ai, { level: 'B1', learning: 'en', native: 'arz' }, ['Would that [x]', 'Perchance [x]', 'Lest [x]'].map((f) => ({ frame: f, gloss: 'g' })));
  assert.deepEqual([...got].map(([i, { worth }]) => [i, worth.instead]), [[0, 'I wish [x]'], [1, null]]);
});

test('structures from before get their level and verdict in the background, once', async () => {
  const w = fake({ judge_structures: [{ structures: [{ number: 1, cefr: 'B2', worth: taught.worth }] }] });
  const lesson = await writeLesson(fake({ teach_structure: [taught] }).ai, job);
  const store = openStore(':memory:', () => 1_800_000_000_000);
  const id = store.structures.addText(text);
  store.structures.setText(id, 'reading');
  store.structures.setFound(id, { title: 'x', level: 'B2', structures: [{ frame, line, gloss: 'main point' }], known: [] });
  const one = store.structures.take();
  assert.ok(one);
  store.structures.setLesson(one.id, { ...lesson, cefr: undefined, worth: undefined });
  assert.equal(store.structures.withoutWorth().length, 1);
  createStructures(store, () => w.deps).start();
  for (let i = 0; i < 50 && store.structures.withoutWorth().length; i++) await new Promise((go) => setTimeout(go, 5));
  const { lesson: now } = store.structures.get(one.id);
  assert.deepEqual([now?.cefr, now?.worth?.verdict, now?.when], ['B2', 'learn', lesson.when]);
  assert.equal(w.calls.filter((c) => c.toolName === 'judge_structures').length, 1);
});

test('practice: a begun sentence is judged with its beginning, and one in a situation with that', async () => {
  const lesson = await writeLesson(fake({ teach_structure: [taught] }).ai, job);
  const w = fake({ check_sentence: [{ verdict: 'correct', usedWord: true, points: [], better: 'x y', otherWord: null, heard: [], native: { say: 'x', note: 'x' } }] });
  await checkPractice(w.ai, lesson, 'finish', 0, 'The thing about remote work is that it is quiet');
  assert.match(JSON.stringify(w.calls[0]?.content), /<finish>The thing about remote work is that/);
  assert.match(w.calls[0]?.system ?? '', /sentence structure to use/);
  await assert.rejects(checkPractice(w.ai, lesson, 'finish', 0, 'The thing about remote work is that'), /Finish/);
  await checkPractice(w.ai, lesson, 'say', 0, 'x y');
  assert.match(JSON.stringify(w.calls[1]?.content), /<situation>/);
  assert.doesNotMatch(JSON.stringify(w.calls[1]?.content), /finish/);
});

test('from a text to owned structures and cards', async () => {
  const store = openStore(':memory:', () => 1_800_000_000_000);
  const w = fake({ find_structures: [found, { ...found, structures: [] }], teach_structure: [taught, new AppError('unavailable', 'x', 'limit'), { ...taught, starts: [] }] });
  const structures = createStructures(store, () => w.deps);
  const settle = async () => { for (let i = 0; i < 50; i++) await new Promise((done) => setImmediate(done)); };
  const id = store.structures.addText(text);
  structures.start();
  await settle();
  let state = structures.state(id, 'claude-code');
  assert.equal(state.text.title, 'Building products');
  assert.equal(state.stopped?.reason, 'limit');
  assert.deepEqual(state.structures.map((s) => s.status), ['ready', 'waiting']);
  structures.start();
  await settle();
  state = structures.state(id, 'claude-code');
  assert.deepEqual([state.structures.map((s) => s.status), state.busy, state.stopped], [['ready', 'failed'], false, null]);

  const [first, second] = state.structures;
  assert.ok(first && second);
  assert.equal(store.structures.said(first.id, 'One.').right, 1);
  assert.equal(store.structures.said(first.id, 'One.').right, 1, 'the same sentence does not count twice');
  assert.equal(store.structures.said(first.id, 'Two.').right, 2);

  assert.equal(store.structures.addToCards([first.id, second.id]), 1, 'one without a lesson has no card');
  assert.equal(store.structures.addToCards([first.id]), 0);
  assert.equal(store.queue()[0]?.data.term, frame);
  assert.deepEqual(store.withoutPhoto(), [], 'structures need no photo');

  store.structures.setRemoved(second.id, true);
  assert.equal(store.structures.of(id).length, 1);
  assert.equal(store.structures.frames('en').length, 2, 'a removed one is not taught again');
  const card = store.structures.get(first.id).cardId ?? '';
  store.remove(card);
  assert.equal(store.structures.get(first.id).cardId, null);
  store.structures.addToCards([first.id]);
  store.structures.removeText(id);
  assert.equal(store.structures.all().length, 0);
  assert.equal(store.words().length, 1, 'the card stays');
});

test('a structure gets a picture of its situation, and joins the reviews for tomorrow', async () => {
  const today = 1_800_000_000_000;
  const store = openStore(':memory:', () => today);
  const w = fake({ find_structures: [found], teach_structure: [taught], photo_searches: [{ queries: ['a', 'b', 'c', 'd', 'e'], emoji: ['🏠'] }], pick_photo: [{ choice: 1 }] });
  const structures = createStructures(store, () => w.deps);
  const id = store.structures.addText(text);
  structures.start();
  for (let i = 0; i < 80; i++) await new Promise((done) => setImmediate(done));
  const [first, second] = store.structures.of(id);
  assert.ok(first && second);
  assert.equal(first.line, '*The thing about* building products *is that* nobody tells you when you are done.');
  assert.equal(first.lesson?.card.image?.url, '/api/photos/x.jpg');
  assert.deepEqual(store.structures.withoutPhoto(), []);
  assert.match(JSON.stringify(w.calls.find((c) => c.toolName === 'photo_searches')?.content), /<situation>Your friend thinks/);

  assert.ok(store.structures.joinReviews(first.id));
  assert.ok(!store.structures.joinReviews(first.id));
  assert.equal(store.queue().length, 0, 'not on the day it was practised');
  assert.equal(store.words()[0]?.due, today + 86_400_000);
  assert.ok(store.words()[0]?.data?.image);
  store.structures.leaveReviews(first.id);
  assert.equal(store.words().length, 0);
  assert.equal(store.structures.get(first.id).cardId, null);
});

test('structures met one by one gather in one text, each only once, and get their lessons', async () => {
  const store = openStore(':memory:');
  const { deps } = fake({ teach_structure: [taught] }, false);
  const id = store.structures.addMet({ frame, line, gloss: 'main point' }, 'B1');
  assert.equal(store.structures.addMet({ frame: 'the thing about [x] is that [y]', line, gloss: 'the same' }, 'B1'), id);
  assert.equal(store.structures.addMet({ frame: '[something] comes down to [what matters]', line: 'It comes down to trust.', gloss: 'what matters' }, 'B1'), id);
  assert.equal(store.structures.texts().length, 1);
  assert.equal(store.structures.of(id).length, 2);
  const structures = createStructures(store, () => deps);
  structures.start();
  for (let i = 0; i < 50 && store.structures.of(id).some((s) => s.status !== 'ready' && s.status !== 'failed'); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(store.structures.of(id)[0]?.status, 'ready');
  store.close();
});
