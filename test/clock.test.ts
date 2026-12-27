import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStudy } from '../lib/client/clock';

test('only time on study pages counts', () => {
  for (const path of ['/review', '/practice', '/talk', '/talk/abc', '/talk/fixes', '/library', '/episode/abc', '/story/abc', '/stories', '/structures/new', '/words', '/words/abc', '/add', '/add/check']) assert.ok(isStudy(path), path);
  for (const path of ['/', '/progress', '/settings', '/usage', '/welcome', '/stories/setup', '/widget']) assert.ok(!isStudy(path), path);
});
