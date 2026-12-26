import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCard, ratingPreview } from '../lib/core/schedule';
import { dayNumber, endOfDay } from '../lib/days';

test('a day ends one millisecond before the next, also when the clocks change', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'Africa/Cairo';
  try {
    // On 28 October 2027 the hour before midnight comes twice in Egypt; 30 April 2027 has no midnight.
    for (const [month, day] of [[9, 28], [3, 29], [3, 30], [6, 1]] as const) {
      const noon = new Date(2027, month, day, 12).getTime();
      assert.equal(dayNumber(endOfDay(noon)), dayNumber(noon));
      assert.equal(dayNumber(endOfDay(noon) + 1), dayNumber(noon) + 1);
    }
    const late = new Date(2027, 9, 28, 0, 30).getTime();
    assert.equal(dayNumber(ratingPreview(newCard(late), late).again), dayNumber(late) + 1, 'not twice on the long day');
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});
