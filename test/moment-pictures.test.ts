import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CardData, CardImage, Situation } from '../lib/contract';
import { DRAWN, pictureAt } from '../lib/core/drawing';
import { createMomentPictures } from '../lib/moment-pictures';
import { openStore } from '../lib/store';
import { card, fake } from './helpers';

const photo: CardImage = { url: '/api/photos/old.jpg', alt: '', credit: 'ann, Pixabay', page: 'https://pixabay.com/desk-1' };
const fresh = ['desk', 'train', 'beach'].map((place, i): Situation => ({ ...card.situations[i]!, ask: { native: `${place} 1.`, target: `At the ${place}.` } }));
const moment = (number: number, place: string) => ({ number, queries: [place, `${place} people`, `empty ${place}`], emoji: ['🚲'] });
const moments = { moments: [moment(1, 'desk'), moment(2, 'train'), moment(3, 'beach')] };
const settled = async (p: { busy: boolean }) => { while (p.busy) await new Promise((done) => setTimeout(done, 1)); };

/** A card of which the situations were replaced after three easy answers. */
function world(image: CardImage | null = photo) {
  let now = new Date(2026, 11, 20, 12).getTime();
  const store = openStore(':memory:', () => now);
  store.restore('c', { ...card, image });
  store.accept(['c']);
  const replace = (situations: Situation[]) => {
    for (let i = 0; i < 3; i++) {
      now = Math.max(now, store.get('c').due);
      store.review({ cardId: 'c', rating: 'easy', answer: 'a', result: { verdict: 'correct', said: [], better: 'b', points: [], otherWord: null } });
    }
    const [easy] = store.easyCards();
    return easy !== undefined && store.setSituations(easy, situations);
  };
  const run = async (deps: ReturnType<typeof fake>['deps']) => {
    const pictures = createMomentPictures(store, () => deps);
    pictures.start();
    await settled(pictures);
    return pictures;
  };
  const shown = () => { const data = store.get('c').data as CardData; return data.situations.map((s) => pictureAt(data, s)); };
  return { store, replace, run, shown };
}

test('new situations each get a photo of their own, never the old one, and the first ones keep that of the card', async () => {
  const { store, replace, run, shown } = world();
  const { deps, calls } = fake({ moment_photos: [moments], pick_photo: [{ choice: 1 }] });
  await run(deps);
  assert.equal(calls.length, 0, 'the first situations came with the photo of the card');
  assert.ok(replace(fresh));
  assert.deepEqual(shown(), [photo, photo, photo], 'until the new ones are there');
  await run(deps);
  assert.deepEqual(calls.map((c) => c.toolName), ['moment_photos', 'pick_photo', 'pick_photo', 'pick_photo']);
  const pages = shown().map((image) => image?.page);
  assert.equal(new Set([...pages, photo.page]).size, 4, 'four different photos');
  assert.ok(pages[1]?.includes('train') && pages[2]?.includes('beach'));
  assert.deepEqual(store.get('c').data?.image, photo, 'the page of the word keeps its photo');
  await run(deps);
  assert.equal(calls.length, 4, 'nothing is left to look for');
});

test('a photo the learner chose stays', async () => {
  for (const image of [{ ...photo, own: true }, { ...photo, credit: '', page: '' }, { ...photo, credit: 'example.com' }]) {
    const { replace, run, shown } = world(image);
    replace(fresh.map((s) => ({ ...s, image: { ...photo, url: 'other' } })));
    assert.deepEqual(shown(), [image, image, image]);
    replace(fresh);
    const { deps, calls } = fake({});
    await run(deps);
    assert.equal(calls.length, 0);
  }
});

test('without a photo that fits, the situation is drawn', async () => {
  const { replace, run, shown } = world();
  replace(fresh);
  await run(fake({ moment_photos: [moments], pick_photo: [{ choice: 0 }] }).deps);
  assert.ok(shown().every((image) => image?.credit === DRAWN && decodeURIComponent(image.url).includes('🚲')));
});

test('without the internet the old photo stays and it is tried again; a missing answer is not asked for ever', async () => {
  const { store, replace, run, shown } = world();
  replace(fresh);
  await run(fake({ moment_photos: [moments] }, false).deps);
  assert.deepEqual(shown(), [photo, photo, photo]);
  assert.equal(store.withoutMomentPictures().length, 1);
  const { deps, calls } = fake({ moment_photos: [{ moments: [moment(2, 'train')] }], pick_photo: [{ choice: 1 }] });
  await run(deps);
  assert.equal(calls.length, 2);
  assert.deepEqual(store.get('c').data?.situations.map((s) => Boolean(s.image)), [false, true, false]);
});

test('a situation that was replaced meanwhile does not get the picture', () => {
  const { store, replace } = world();
  replace(fresh);
  store.setMomentPicture('c', card.situations[0]!, { image: { ...photo, url: 'late' }, emoji: [] });
  assert.ok(store.get('c').data?.situations.every((s) => !s.image));
});
