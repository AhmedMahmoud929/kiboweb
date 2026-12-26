import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinSpoken } from '../lib/core/spoken';

test('a pause does not end the sentence', () => {
  assert.equal(joinSpoken(['I would like to postpone.', 'The meeting to Monday.'], 'en'), 'I would like to postpone the meeting to Monday.');
  assert.equal(joinSpoken(['We need', ' To leave', 'now '], 'en'), 'We need to leave now');
  assert.equal(joinSpoken(['Because.', "I'm tired.", 'I left on.', 'Monday.'], 'en'), "Because I'm tired I left on Monday.");
  assert.equal(joinSpoken(['She works for.', 'NASA.'], 'en'), 'She works for NASA.');
});
test('a question is over, and nothing is lost', () => {
  assert.equal(joinSpoken(['Are you coming?', 'We are late.'], 'en'), 'Are you coming? We are late.');
  assert.equal(joinSpoken(['', '  '], 'en'), '');
  assert.equal(joinSpoken(['Hello.'], 'en'), 'Hello.');
});
test('German nouns keep their capital', () => {
  assert.equal(joinSpoken(['Ich habe.', 'Hunger.', 'Und ich will essen.'], 'de'), 'Ich habe Hunger und ich will essen.');
});
