import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tintOf } from '../lib/core/color';

const picture = (...parts: [number, [number, number, number]][]) => parts.flatMap(([n, rgb]) => Array.from({ length: n }, () => [...rgb, 255]).flat());

test('a cover gives its page the colour that stands out', () => {
  const glove = tintOf(picture([800, [255, 255, 255]], [200, [170, 30, 35]]));
  assert.ok(glove && glove.h > 15 && glove.h < 35 && glove.c > 0.1 && glove.c <= 0.15);
  const night = tintOf(picture([700, [29, 58, 95]], [100, [242, 184, 114]]));
  assert.ok(night && night.h > 240 && night.h < 270);
  assert.equal(tintOf(picture([500, [20, 20, 20]], [500, [230, 230, 230]])), null);
  // A speck of colour on a grey photo is not its colour.
  assert.equal(tintOf(picture([990, [120, 120, 120]], [10, [255, 0, 0]])), null);
});
