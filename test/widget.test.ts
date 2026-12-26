import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CardRow } from '../lib/contract';
import { wordsToRemember } from '../lib/widget';
import { card } from './helpers';

const NOW = new Date(2026, 5, 10, 12).getTime();
const DAY = 86_400_000;
const row = (id: string, more: Partial<CardRow>): CardRow => ({
  id, input: id, context: null, status: 'active', error: null, detail: null, sure: false, data: { ...card, term: id }, learning: 'en',
  due: NOW + 3 * DAY, reps: 2, lapses: 0, strength: 'learning', paused: false, createdAt: 0, ...more,
});
const ids = (rows: CardRow[]) => wordsToRemember(rows, NOW).map((w) => w.id);

test('the widget shows hard words first and leaves out what is due today, new, paused or a structure', () => {
  assert.deepEqual(ids([
    row('known', { strength: 'known', lapses: 9 }), row('easy', {}), row('hard', { lapses: 3 }),
    row('due', { due: NOW }), row('new', { reps: 0 }), row('paused', { paused: true }), row('frame', { data: { ...card, term: 'The thing is [x]' } }), row('draft', { status: 'draft' }),
  ]), ['hard', 'easy', 'known']);
});

test('words that are due count only when there is nothing else', () => {
  assert.deepEqual(ids([row('due', { due: NOW }), row('new', { reps: 0, due: NOW + 1 })]), ['due', 'new']);
  assert.deepEqual(ids([]), []);
  assert.equal(ids(Array.from({ length: 30 }, (_, i) => row(`w${i}`, {}))).length, 12);
});
