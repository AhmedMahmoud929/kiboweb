import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinSpoken, onlyTidied, tidySpoken } from '../lib/core/spoken';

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

test('sounds of thinking and words said twice are gone, and mistakes stay', () => {
  const says: [string, string][] = [
    ['Uh, I I think the the key was, umm, here', 'I think the key was here'], ['I want to I want to go', 'I want to go'], ["I'm I'm sorry", "I'm sorry"], ['Um', ''],
    ['It is very very good', 'It is very very good'], ['I had had enough', 'I had had enough'], ['He go home. He go home.', 'He go home. He go home.'], ['I am agree', 'I am agree'],
  ];
  for (const [heard, clean] of says) assert.equal(tidySpoken(heard, 'en'), clean);
  assert.equal(tidySpoken('Ähm ich ich habe Zeit', 'de'), 'Ich habe Zeit');
  assert.equal(tidySpoken('Iıı ben ben geldim', 'tr'), 'Ben geldim');
});
test('what was taken back or heard wrong may go, a corrected mistake may not', () => {
  for (const [said, clean] of [['on Monday no sorry on Tuesday', 'On Tuesday.'], ['so I cooking I cooked it', 'So I cooked it.'], ['we took a small goat across the river', 'We took a small boat across the river.'], ['I have a big a small dog', 'I have a small dog'], ['yes here is the recipe for the shoes', 'Yes, here is the receipt for the shoes.']] as const) assert.ok(onlyTidied(said, clean), said);
  for (const [said, clean] of [['I am agree with you', 'I agree with you'], ['I buyed it yesterday', 'I bought it yesterday'], ['he go home', 'He goes home'], ['they are broke', 'They are broken'], ['I need go', 'I need to go'], ['I have keep it', 'I have kept it'], ['they will lost the keys', 'They will lose the keys'], ['it depends of the day', 'It depends on the day'], ['we discuss about it', 'We discuss it']] as const) assert.ok(!onlyTidied(said, clean), said);
});
