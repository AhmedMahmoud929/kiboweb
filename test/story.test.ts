import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StoryWord } from '../lib/contract';
import { AppError } from '../lib/core/errors';
import { checkTalk } from '../lib/core/check';
import { checkGap, gapsOf, sentencesOf, shuffled, writeChapter, type StoryOrder } from '../lib/core/story';
import { nextGenre, nextTotal, pickWords } from '../lib/core/taste';
import { openStore } from '../lib/store';
import { createStories } from '../lib/stories';
import { card, fake } from './helpers';

const word = (term: string, native = 'معنى'): StoryWord => ({ cardId: term, term, gloss: term, native });
const words = [word('hesitate', 'يتردد'), word('give up'), word("It's not that [wrong reason], it's more that [real reason]")];
const filler = Array.from({ length: 12 }, (_, i) => `Karim put cup number ${i} on table nine and looked at the empty chair again.`);
const told = {
  title: 'The *Man* at Table Nine', plan: 'The man is waiting for Karim himself.', heading: 'Ten to twelve', teaser: 'He never drinks it.',
  paragraphs: ['"*It\'s not that* he\'s rude," she says. "*It\'s more that* he\'s counting."', 'Karim *hesitates* at the *door*, and then he knocks.', ...filler],
  choices: [0, 1].map((i) => ({ ask: `Why does he wait? ${i}`, options: ['He is lost.', 'He is early.', 'He counts.'], right: 2, why: 'منى قالت إنه بيعد.' })),
  events: ['It rains.', 'Karim makes coffee.', 'He finds an envelope.', 'The man comes.'], talk: 'What would you do?',
};
const order: StoryOrder = { learning: 'en', native: 'arz', level: 'B1', genre: 'mystery', length: 'short', number: 1, total: 3, likes: 'football', words, before: ['Old: story'], soFar: null };

test('a chapter keeps the marks of the learner’s words and loses every other', async () => {
  const good = { ...told, paragraphs: [told.paragraphs[0]!, 'Karim *hesitates* at the *door*, and then he knocks.', 'He never *gave up*.', ...filler] };
  const { ai, calls } = fake({ write_story: [{ ...good, paragraphs: filler }, good] });
  const { title, chapter } = await writeChapter(ai, order);
  assert.equal(calls.length, 2, 'a story without the words is refused once');
  assert.equal(title, 'The Man at Table Nine');
  assert.equal(chapter.paragraphs[0], good.paragraphs[0]);
  assert.equal(chapter.paragraphs[1], 'Karim *hesitates* at the door, and then he knocks.');
  assert.deepEqual(chapter.words, words);
  const [gap, ...others] = gapsOf(chapter, 'en');
  assert.deepEqual([gap?.before, gap?.word, gap?.after], ['Karim ', 'hesitates', ' at the door, and then he knocks.']);
  assert.equal(others.length, 0, 'a structure and a line that is too short give no gap');
  assert.deepEqual(['Hesitates', 'hesitate', 'hesitated', 'waits', ''].map((t) => checkGap(gap!, t, 'en')), ['right', 'form', 'form', 'wrong', 'wrong']);
});

test('a later chapter is given the plan and the story so far', async () => {
  const good = { ...told, paragraphs: ['Karim *hesitates* and *gives up*.', ...filler] };
  const { ai, calls } = fake({ write_story: [good] });
  const { chapter } = await writeChapter(ai, order);
  await writeChapter(ai, { ...order, number: 2, soFar: { title: 'T', plan: 'secret plan', chapters: [chapter] } });
  const sent = calls[1]!.content.map((c) => (c.type === 'text' ? c.text : '')).join('');
  assert.match(sent, /<plan>secret plan<\/plan>/);
  assert.match(sent, /<chapter_1>[\s\S]*Karim hesitates and gives up/);
  assert.doesNotMatch(sent, /told_before/);
  assert.match(calls[1]!.system, /chapter 2 of 3/);
});

test('sentences are cut without tearing a mark', () => {
  assert.deepEqual(sentencesOf('He *stopped. Then* he ran. *Fast* is good.', 'en').map((s) => s.trim()), ['He stopped.', 'Then he ran.', '*Fast* is good.']);
  for (let i = 0; i < 50; i++) assert.notDeepEqual(shuffled(4), [0, 1, 2, 3]);
});

test('words that were got wrong come first, then the ones due soon; words of the last chapters wait', () => {
  const now = 1_800_000_000_000, day = 86_400_000;
  const c = (term: string, due: number, missed: number | null = null, reps = 3) => ({ id: term, term, due: now + due * day, reps, missed: missed === null ? null : now - missed * day });
  const cards = [c('later', 20), c('soon', 1), c('new', 0, null, 0), c('wrong', 9, 1), c('[a] b [c]', 1), c('[d] e', 1.5), c('told', 0), c('told but wrong', 5, 0.1), c('wrong long ago', 30, 40)];
  const picked = (size: number) => pickWords(cards, { now, size, frames: 1, recent: { terms: ['told', 'told but wrong'], at: now - day } }).map((w) => w.term);
  assert.deepEqual(picked(8), ['told but wrong', 'wrong', 'soon', '[a] b [c]', 'later', 'wrong long ago', 'new', 'told']);
  assert.equal(picked(3).length, 3);
});

test('kinds and shapes take turns', () => {
  assert.equal(nextGenre(['mystery', 'funny'], ['mystery']), 'funny');
  assert.equal(nextGenre(['mystery', 'funny'], ['funny', 'mystery']), 'mystery');
  assert.deepEqual([nextTotal('mix', null), nextTotal('mix', 3), nextTotal('mix', 1), nextTotal('single', 3)], [3, 1, 3, 1]);
});

test('the talk after a story is judged without a word', async () => {
  const { ai, calls } = fake({ check_sentence: [{ verdict: 'correct', usedWord: false, points: [], better: 'I would run.', otherWord: null, heard: [], native: { say: 'x', note: 'x' } }] });
  assert.equal((await checkTalk(ai, order, 'What would you do?', 'I would run.')).verdict, 'correct');
  assert.equal(calls.length, 1);
});

test('one chapter a day, and the schedule of the cards stays as it was', async () => {
  const at = Date.now();
  const clock = { now: at - 2 * 86_400_000 };
  const store = openStore(':memory:', () => clock.now);
  for (let i = 0; i < 16; i++) store.restore(`c${i}`, { ...card, term: `word${i}` });
  const ids = Array.from({ length: 16 }, (_, i) => `c${i}`);
  store.accept(ids);
  const { deps } = fake({});
  let refused = true;
  deps.ai = async ({ content: [sent] }) => {
    if (refused) { refused = false; throw new AppError('unavailable', 'x', 'limit'); }
    const [a, b] = [...(sent?.type === 'text' ? sent.text : '').matchAll(/^(?:<words>)?([\w ]+): /gm)].map((m) => m[1]);
    return { data: { ...told, paragraphs: [`Karim saw *${a}* and *${b}*.`, ...filler] }, model: 'fake', inputTokens: 1, outputTokens: 1 };
  };
  const stories = createStories(store, () => deps);
  const today = () => stories.today('claude-code');
  const settled = async () => { while (stories.busy) await new Promise((r) => setTimeout(r, 1)); };
  assert.equal(today().state, 'off');
  for (const cardId of ids.slice(0, 8)) store.review({ cardId, rating: 'good', answer: 'a', result: null });
  clock.now = at;
  for (const cardId of ids.slice(8)) store.review({ cardId, rating: 'good', answer: 'a', result: null });
  assert.equal(today().state, 'found');
  store.stories.saveTaste({ genres: ['mystery'], length: 'short', shape: 'chapters', likes: '' });
  stories.write('claude-code', false);
  await settled();
  assert.equal(today().stopped?.reason, 'limit');
  const before = ids.map((id) => ({ ...store.get(id) }));
  assert.equal(stories.write('claude-code', false).state, 'writing');
  await settled();
  const first = today();
  assert.equal(first.state, 'ready');
  assert.equal(first.story?.more, 2);
  stories.write('claude-code', true);
  assert.equal(stories.busy, false, 'nothing new while one waits');
  store.stories.setRead(first.story!.chapter.id);
  store.stories.setScore(first.story!.chapter.id, { right: 4, of: 5 });
  assert.equal(today().state, 'read');
  assert.equal(stories.write('claude-code', false).state, 'read');
  stories.write('claude-code', true);
  await settled();
  assert.equal(today().story?.chapter.number, 2);
  assert.deepEqual(ids.map((id) => store.get(id)), before);
  // Dropped after its first chapter: that one stays on the shelf, and another story begins.
  stories.another('claude-code');
  await settled();
  const [now, old] = store.stories.list().sort((a, b) => a.total === 1 ? 1 : -1);
  assert.deepEqual([old?.total, old?.chapters.length, now?.chapters.length], [1, 1, 1]);
});
