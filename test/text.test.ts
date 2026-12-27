import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWords } from '../lib/core/answers';
import { headword } from '../lib/core/term';
import { firstLetters, hintSteps, sentenceStart } from '../lib/core/hints';
import { markTerm, splitTask } from '../lib/core/mark';
import { suggestRating } from '../lib/core/suggest';
import type { CheckResult } from '../lib/contract';

test('finds the word again in a sentence edited by hand', () => {
  assert.equal(markTerm('They postponed the trip.', 'postpone', 'en'), 'They *postponed* the trip.');
  assert.equal(markTerm("We've run out of milk, sorry.", 'run out of', 'en'), "We've *run out of* milk, sorry.");
  assert.equal(markTerm('She put it off again.', 'put off', 'en'), 'She *put* it off again.');
  assert.equal(markTerm('They delayed it.', 'postpone', 'en'), null);
});

test('splits a situation into the moment and the task', () => {
  assert.deepEqual(splitTask('الاجتماع بكرة، والعميل طلب يبقى يوم الاتنين. قول لمديرك.'), { ask: 'الاجتماع بكرة، والعميل طلب يبقى يوم الاتنين.', task: 'قول لمديرك.' });
  assert.deepEqual(splitTask('نسيت؟ الجو وحش. اعتذرله'), { ask: 'نسيت؟ الجو وحش.', task: 'اعتذرله' });
  assert.equal(splitTask('قول لمديرك.'), null);
});

test('hints show half of the letters and never the word', () => {
  const shown = (term: string) => firstLetters(term).map((c) => (c.kind === 'hidden' ? '·' : c.char)).join('');
  assert.equal(shown('postpone'), 'post····');
  assert.equal(shown('run out of'), 'run o·· ··');
  assert.equal(sentenceStart('We need to *postpone* the meeting.'), 'We need to …');
  assert.equal(sentenceStart('*Postpone* it until next week.'), '… it until next week …');
  assert.deepEqual(hintSteps(false, ''), ['meaning', 'words']);
  assert.deepEqual(hintSteps(true, 'We …'), ['meaning', 'words', 'letters', 'start']);
});

test('a verb is shown with to, and a term that already has it is not doubled', () => {
  assert.equal(headword('overturn', 'verb', 'en'), 'to overturn');
  assert.equal(headword('to overturn', 'verb', 'en'), 'to overturn');
  assert.equal(headword('run out of', 'phrasal verb', 'en'), 'to run out of');
  assert.equal(headword('refund', 'noun', 'en'), 'refund');
  assert.equal(headword('postpone', 'verb', 'de'), 'postpone');
});

test('reads pasted lists', () => {
  assert.deepEqual(parseWords('- refund\n2. run out of\n\nRefund\n• reliable'), ['refund', 'run out of', 'reliable']);
  assert.deepEqual(parseWords('one, two، three'), ['one', 'two', 'three']);
});

test('a word that needed its first letters is offered as forgotten', () => {
  const right: CheckResult = { verdict: 'correct', said: [], better: 'a', points: [], otherWord: null };
  assert.equal(suggestRating(right, []), 'easy');
  assert.equal(suggestRating({ ...right, verdict: 'fix' }, ['words']), 'good');
  assert.equal(suggestRating(right, ['words', 'start']), 'hard', 'the word itself was on the screen');
  assert.equal(suggestRating(right, ['meaning']), 'good');
  assert.equal(suggestRating(null, []), 'hard');
  assert.equal(suggestRating(right, ['words', 'letters']), 'again');
  assert.equal(suggestRating(null, ['words', 'letters', 'start']), 'again');
});
