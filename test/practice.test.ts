import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flowing, locate } from '../lib/core/locate';
import { nextUp, stepsOf } from '../lib/core/practice';
import { letters } from '../lib/core/term';

test('a round takes begun structures first, leaves out owned ones, and puts the ones just seen last', () => {
  const rows = [{ id: 'a', right: 0 }, { id: 'b', right: 2 }, { id: 'c', right: 1 }, { id: 'd', right: 0 }, { id: 'e', right: 0 }];
  assert.deepEqual(nextUp(rows).map((r) => r.id), ['c', 'a', 'd', 'e']);
  assert.deepEqual(nextUp(rows, ['a', 'c', 'd']).map((r) => r.id), ['e', 'a', 'c', 'd']);
});

test('sentences are found in a text whatever its line breaks, case and punctuation', () => {
  const text = 'So.\nin the end\nit ALL comes down to trust! And more.';
  const [place, ...rest] = locate(text, [{ id: 'x', line: 'In the end, it all *comes down to* trust.' }, { id: 'gone', line: 'Not in here.' }, { id: 'inside', line: 'comes down to trust' }]);
  assert.equal(rest.length, 0);
  assert.equal(place && text.slice(place.from, place.to), 'in the end\nit ALL comes down to trust!');
});

test('lines broken in the middle of a sentence are joined, others stay apart', () => {
  assert.equal(flowing('It is more that we were\nscared to show it.\nIn the end\n\nwe did.\nand then'), 'It is more that we were scared to show it.\n\nIn the end we did.\n\nand then');
  const long = Array.from({ length: 40 }, () => 'words without any full stop').join('\n');
  assert.ok(flowing(long).split('\n\n').every((p) => p.length < 540));
  assert.equal(letters(flowing(long)), letters(long));
});

test('a new structure takes four scenes; a begun one only a line from memory', () => {
  assert.deepEqual(stepsOf(0).steps.map((s) => s.kind), ['hear', 'finish', 'say', 'recall']);
  assert.deepEqual(stepsOf(1).steps.map((s) => s.kind), ['hear', 'recall']);
  for (const right of [0, 1]) {
    const { steps, spare } = stepsOf(right);
    assert.ok(spare && !steps.some((s) => s.kind !== 'hear' && s.kind !== 'finish' && s.index === spare.index), 'the spare one is a situation not asked yet');
  }
  assert.equal(stepsOf(2).spare, null);
});
