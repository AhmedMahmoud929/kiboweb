import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStudy, patience } from '../lib/client/clock';

test('only time on study pages counts', () => {
  for (const path of ['/review', '/practice', '/talk', '/talk/abc', '/talk/fixes', '/library', '/episode/abc', '/story/abc', '/stories', '/structures/new', '/words', '/words/abc', '/add', '/add/check']) assert.ok(isStudy(path), path);
  for (const path of ['/', '/progress', '/settings', '/usage', '/welcome', '/stories/setup', '/widget']) assert.ok(!isStudy(path), path);
});

test('the clock waits as long as the text on the screen takes to read', () => {
  assert.equal(patience(0), 60_000, 'a minute without a text');
  assert.equal(patience(60), 60_000);
  assert.equal(patience(180), 120_000);
  assert.equal(patience(5000), 240_000, 'an open page nobody reads stops');
});
