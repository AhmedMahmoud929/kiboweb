import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesOfText, marked, matchFeed, metIn, nameOf, readPage, readPlaylist, tedNames, topicOf, type FeedItem } from '../lib/core/episodes';
import { translate } from '../lib/core/lookup';
import { writeQuiz } from '../lib/core/quiz';
import { createLibrary } from '../lib/library';
import { openStore } from '../lib/store';
import { card, fake } from './helpers';

const LINES = ['Many people hesitate before they buy a present.', 'Some always postpone their shopping.', 'It takes a lot of patience.', 'Shops close at midnight in winter.', 'Practical things make people happier.', 'A simple umbrella can be better.', 'The person matters more than the present.', 'Whatever you choose, enjoy it.', 'See you next time.'];

test('titles become names, topics and names on ted.com', () => {
  assert.equal(nameOf({ source: 'teded', title: 'Why do we dream? - Amy Adkins' }).speaker, 'Amy Adkins');
  assert.equal(nameOf({ source: 'teded', title: 'Why do we dream? - Amy Adkins' }).name, 'Why do we dream?');
  assert.ok(tedNames('Why do we dream? - Amy Adkins').includes('amy_adkins_why_do_we_dream'));
  assert.equal(topicOf('Why do we eat popcorn at the movies?'), 'food');
  assert.equal(topicOf('Zzz'), null);
});

test('an episode finds its own description, and another one gets none', () => {
  const item = (title: string): FeedItem => ({ title, about: title, page: null, at: 0 });
  const found = matchFeed(['How to love winter ⏲️ 6 Minute English', 'Something else entirely'], [item('How to love winter'), item('Ghosting hurts')]);
  assert.deepEqual(found.map((f) => f?.title), ['How to love winter', undefined]);
});

test('the words of the learner are found in what is said, and marked', () => {
  const words = [{ term: 'postpone' }, { term: 'hinder' }];
  assert.deepEqual(metIn('They postponed it.', words), [{ term: 'postpone' }]);
  assert.equal(marked('They postponed it.', ['postpone']), 'They *postponed* it.');
  assert.equal(linesOfText(LINES.join('\n')).length, LINES.length);
  assert.equal(typeof readPage('<html><body><p>no transcript</p></body></html>'), 'string');
  assert.deepEqual(readPlaylist({}, 'bbc'), { videos: [], next: [] });
});

test('questions are only kept with words that were really said', async () => {
  const word = (term: string, line: string) => ({ term, gloss: 'x', native: 'كلمة', line });
  const quiz = {
    level: 'B1', talk: 'What do you do?', events: ['One a.', 'Two b.', 'Three c.', 'Four d.'],
    choices: [0, 1, 2].map((right) => ({ ask: 'Why?', options: ['a a', 'b b', 'c c'], right, why: 'عشان كده.' })),
    words: [word('hesitate', LINES[0] ?? ''), word('patience', LINES[2] ?? ''), word('umbrella', LINES[5] ?? ''), word('dragon', 'A dragon came.')],
  };
  const w = fake({ write_quiz: [quiz] });
  const made = await writeQuiz(w.ai, { said: LINES.join('\n'), known: [], level: 'B1', learning: 'en', native: 'arz' });
  assert.deepEqual(made.words.map((x) => x.term), ['hesitate', 'patience', 'umbrella']);
});

test('the library keeps its lists, says when nothing came, and takes a pasted text', async () => {
  const store = openStore(':memory:');
  const none = createLibrary(store, () => fake({}).deps, { get: async () => { throw new Error('offline'); }, pause: 0 });
  none.open();
  await none.settled();
  assert.equal(none.state().state, 'failed');

  store.episodes.add('bbc', [{ id: 'aaaaaaaaaaa', source: 'bbc', title: 'How to buy gifts ⏲️ 6 Minute English', seconds: 370 }], 'last');
  store.episodes.setLines('aaaaaaaaaaa', linesOfText(LINES.join('\n')));
  store.enqueue([{ text: 'postpone' }]);
  const made = store.takeQueued();
  assert.ok(made);
  store.setMade(made.id, card);
  store.accept([made.id]);
  const library = createLibrary(store, () => fake({}).deps);
  assert.equal(library.find({ source: 'bbc', topic: null, show: 'all', q: 'gifts', from: 0 }).total, 1);
  assert.equal(library.find({ source: 'teded', topic: null, show: 'all', q: '', from: 0 }).total, 0);
  const open = library.episode('aaaaaaaaaaa', 'claude-code');
  assert.deepEqual([open.text, open.mine.map((m) => m.term)], ['ready', ['postpone']]);
  const text = library.toStructures('aaaaaaaaaaa');
  assert.equal(library.toStructures('aaaaaaaaaaa'), text, 'only once');
});

test('a translation in the wrong language is asked for again', async () => {
  const w = fake({ translate: [{ translation: 'They had to delay it.' }, { translation: 'اضطروا يأجلوه.' }] });
  assert.equal(await translate(w.ai, { learning: 'en', native: 'arz' }, 'B1', 'They had to postpone it.'), 'اضطروا يأجلوه.');
  assert.equal(w.calls.length, 2);
});
