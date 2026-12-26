import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pyramidOf, pyramidRows } from '../lib/core/pyramid';

test('a pyramid has exactly one square an hour and never gets wider upwards', () => {
  for (let n = 1; n <= 300; n++) {
    const rows = pyramidRows(n);
    assert.equal(rows.reduce((a, b) => a + b, 0), n);
    assert.ok(rows.every((r, i) => r % 2 === 1 && r <= (rows[i - 1] ?? Infinity)), `${n}: ${rows}`);
  }
  assert.deepEqual(pyramidRows(9), [5, 3, 1]);
  assert.equal(pyramidOf(200).hoursEach, 1);
});

test('large goals use squares of a few hours', () => {
  for (const goal of [300, 301, 600, 1000, 5000]) {
    const { rows, hoursEach } = pyramidOf(goal);
    const squares = rows.reduce((a, b) => a + b, 0);
    assert.ok(squares <= 300 && squares * hoursEach >= goal && (squares - 1) * hoursEach < goal);
  }
});
