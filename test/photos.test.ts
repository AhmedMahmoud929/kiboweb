import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiCall, Photo, Photos } from '../lib/core/deps';
import { pictureFor } from '../lib/core/card';
import { draw } from '../lib/core/drawing';
import { AppError, isAppError } from '../lib/core/errors';
import { creditOf, findPhotos } from '../lib/core/photos';
import { createCommons, createOpenverse, createPexels, createPixabay } from '../lib/core/photo-sources';
import { card, fake } from './helpers';

const answers = (reply: unknown, status = 200) => {
  const asked: { url: string; headers: Headers }[] = [];
  const send = (async (url: string, init?: RequestInit) => (asked.push({ url, headers: new Headers(init?.headers) }), Response.json(reply, { status }))) as unknown as typeof fetch;
  return { asked, send };
};
const photo = (id: string): Photo => ({ id, site: 'S', page: '', tags: id, previewUrl: '', largeUrl: `l/${id}`, width: 1200, height: 800, user: id });

test('each site is read into the same shape', async () => {
  const pexels = answers({ photos: [{ id: 7, url: 'https://www.pexels.com/photo/7/', alt: 'A desk calendar', width: 4000, height: 2600, photographer: 'Ann', src: { medium: 'https://images.pexels.com/m', large2x: 'https://images.pexels.com/l' } }] });
  const [p] = await createPexels('secret', pexels.send).search('calendar');
  assert.deepEqual([p?.id, p && creditOf(p), p?.tags, p?.largeUrl], ['pexels-7', 'Ann, Pexels', 'A desk calendar', 'https://images.pexels.com/l']);
  assert.ok(!pexels.asked[0]?.url.includes('secret') && pexels.asked[0]?.headers.get('authorization') === 'secret');

  const info = { mime: 'image/jpeg', width: 3000, height: 2000, thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1280px-X.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:X.jpg', extmetadata: { Artist: { value: '<a href="x">Bob &amp; Co</a>' } } };
  const commons = answers({ query: { pages: [{ pageid: 2, title: 'File:Second one.jpg', index: 2, imageinfo: [info] }, { pageid: 1, title: 'File:Empty_meeting room.jpg', index: 1, imageinfo: [info] }] } });
  const [c] = await createCommons(commons.send).search('meeting room');
  assert.deepEqual([c?.id, c && creditOf(c), c?.tags, c?.previewUrl.includes('/500px-X.jpg')], ['commons-1', 'Bob & Co, Wikimedia Commons', 'Empty meeting room', true]);
  assert.ok(commons.asked[0]?.headers.get('user-agent')?.startsWith('KiboWeb'));
  assert.deepEqual(await createCommons(answers({ batchcomplete: true }).send).search('zzz'), [], 'no result has no query');

  const open = answers({ results: [{ id: 'u', title: 'Desk', creator: null, url: 'https://live.staticflickr.com/1.jpg', thumbnail: 'https://api.openverse.org/v1/images/u/thumb/', foreign_landing_url: 'https://flickr.com/1', width: 1024, height: 683, tags: [{ name: 'calendar' }] }] });
  assert.deepEqual((await createOpenverse(open.send).search('desk')).map((o) => [o.tags, o.page]), [['Desk, calendar', 'https://flickr.com/1']]);
  const limited = await createOpenverse(answers({}, 429).send).search('desk').catch((e: unknown) => e);
  assert.ok(isAppError(limited) && limited.reason === 'offline');
  const refused = await createPixabay('secret', answers({}, 400).send).search('desk').catch((e: unknown) => e);
  assert.ok(isAppError(refused) && refused.reason === 'bad_key' && !refused.message.includes('secret'));
});

test('one site that is down does not stop the others, and a site with few searches gets few', async () => {
  const asked: string[] = [];
  const site = (name: string, extra: Partial<Photos> = {}): Photos => ({ name, search: async (q) => (asked.push(`${name} ${q}`), [photo(`${name}-${q}`)]), ...extra });
  const down = site('down', { search: async () => { throw new AppError('unavailable'); } });
  const found = await findPhotos(fake({}).deps, [down, site('a'), site('b', { atMost: 1 })], ['x', 'y']);
  assert.deepEqual(asked.sort(), ['a x', 'a y', 'b x']);
  assert.equal(found.length, 3);
  await assert.rejects(findPhotos(fake({}).deps, [down], ['x']));
});

test('a picture is looked for on the best sites, then on the others, and drawn in the end', async () => {
  const searches = { queries: ['a', 'b', 'c'], emoji: ['📅', 'no', '🏢'] };
  const tools = (calls: AiCall[]) => calls.map((c) => c.toolName);
  const later = fake({ photo_searches: [searches], pick_photo: [{ choice: 0 }, { choice: 1 }] });
  later.deps.morePhotos = [{ name: 'More', search: async (q) => [photo(`more-${q}`)] }];
  const second = await pictureFor(later.deps, card);
  assert.ok(second !== 'no-site' && second.image.credit === 'more-a, S');
  assert.deepEqual(tools(later.calls), ['photo_searches', 'pick_photo', 'pick_photo']);

  const none = fake({ photo_searches: [searches], pick_photo: [{ choice: 0 }] });
  let drawn = '';
  none.deps.saveDrawing = (svg) => { drawn = svg; return '/api/photos/d.svg'; };
  const last = await pictureFor(none.deps, card);
  assert.ok(last !== 'no-site' && last.image.url === '/api/photos/d.svg');
  assert.ok(drawn.includes('📅') && drawn.includes('🏢') && !drawn.includes('>no<'));

  const lost = fake({ photo_searches: [searches], pick_photo: [{ choice: 1 }] });
  lost.deps.savePhoto = async () => { throw new AppError('unavailable'); };
  const kept = await pictureFor(lost.deps, card);
  assert.ok(kept !== 'no-site' && kept.image.url.endsWith('.svg'), 'a photo that cannot be downloaded is no reason for an empty card');
});

test('only emoji get into a drawing', () => {
  const svg = draw('x', ['<script>', '🧳', '1', 'a']);
  assert.ok(!svg.includes('script') && svg.includes('🧳'));
  assert.ok(draw('x', []).includes('💭'));
});
