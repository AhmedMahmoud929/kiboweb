import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CardData } from '../lib/contract';
import { DRAWN, pictureAt } from '../lib/core/drawing';
import { suggestRating } from '../lib/core/suggest';
import { createScenes } from '../lib/scenes';
import { openStore } from '../lib/store';
import { card, fake } from './helpers';

const drawn: CardData = { ...card, image: { url: '/api/photos/d.svg', alt: '', credit: DRAWN, page: '' } };
const settled = async (s: { busy: boolean }) => { while (s.busy) await new Promise((done) => setTimeout(done, 1)); };

test('a drawing shows the situation that is asked, and a photo stays', async () => {
  const store = openStore(':memory:', () => 0);
  store.restore('d', drawn);
  store.restore('p', { ...card, image: { ...drawn.image!, credit: 'ann, Pixabay' } });
  const { deps, calls } = fake({ draw_scenes: [{ moments: [{ number: 1, emoji: ['🚲', '🚶'] }, { number: 2, emoji: ['📅'] }, { number: 3, emoji: [] }] }] });
  const scenes = createScenes(store, () => deps);
  scenes.start();
  await settled(scenes);
  const { data } = store.get('d');
  assert.deepEqual(data?.situations.map((s) => s.emoji), [['🚲', '🚶'], ['📅'], []]);
  assert.equal(store.get('p').data?.situations[0]?.emoji, undefined);
  const url = decodeURIComponent(pictureAt(data!, data!.situations[0]!)?.url ?? '');
  assert.ok(url.startsWith('data:image/svg+xml,<svg') && url.includes('🚲') && !url.includes('📅'));
  assert.equal(pictureAt(data!, data!.situations[2]!)?.url, '/api/photos/d.svg', 'without anything to draw the first drawing stays');
  scenes.start();
  await settled(scenes);
  assert.equal(calls.length, 1, 'a card is asked about once');
});

test('an answer that leaves a card out does not ask for ever', async () => {
  const store = openStore(':memory:', () => 0);
  store.restore('d', drawn);
  const { deps, calls } = fake({ draw_scenes: [{ moments: [{ number: 1, emoji: ['🚲'] }] }] });
  const scenes = createScenes(store, () => deps);
  scenes.start();
  await settled(scenes);
  assert.equal(calls.length, 1);
  assert.equal(store.get('d').data?.situations[0]?.emoji, undefined);
});

test('two fixes or three are hard, one is medium', () => {
  const point = { from: 'a', to: 'b', why: 'c' };
  const rate = (n: number) => suggestRating({ verdict: 'fix', said: [], better: '', points: Array(n).fill(point), otherWord: null }, []);
  assert.deepEqual([1, 2, 3].map(rate), ['good', 'hard', 'hard']);
});
