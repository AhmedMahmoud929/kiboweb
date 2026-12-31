import { z } from 'zod';
import { app } from '@/lib/app';
import type { CardData, CardImage } from '@/lib/contract';
import { AppError } from '@/lib/core/errors';
import { altOf, creditOf, findPhotos } from '@/lib/core/photos';
import { body, route, type Params } from '@/lib/http';

const MAX_UPLOAD = 8 * 1024 * 1024;
const Page = z.coerce.number().int().min(0).max(20).catch(0);
const Choice = z.union([z.object({ pick: z.string().max(40), page: Page }), z.object({ link: z.string().trim().max(2000) })]);

async function dataOf(id: string): Promise<CardData> {
  const { data } = (await app()).store.get(id);
  if (!data) throw new AppError('bad_request', 'this card is not made yet');
  return data;
}
async function search(data: CardData, page: number) {
  const deps = (await app()).deps();
  return findPhotos(deps, [...deps.photos, ...deps.morePhotos], data.queries, page * 8);
}

export const dynamic = 'force-dynamic';
/** Eight photos to choose from; `?page=` gives eight others. */
export const GET = route(async (request, { params }: Params<'id'>) => {
  const photos = await search(await dataOf((await params).id), Page.parse(new URL(request.url).searchParams.get('page')));
  return { options: photos.map((p) => ({ id: p.id, preview: p.previewUrl, alt: altOf(p), source: p.page })) };
});
/** JSON picks an option or a link; an image body is a pasted, dropped or chosen file. */
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { store, files } = await app();
  const { id } = await params;
  const data = await dataOf(id);
  let image: CardImage;
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    if (Number(request.headers.get('content-length')) > MAX_UPLOAD) throw new AppError('bad_request', 'That photo is larger than 8 MB.');
    image = { url: files.save(new Uint8Array(await request.arrayBuffer())), alt: '', credit: '', page: '' };
  } else {
    const choice = await body(request, Choice);
    if ('link' in choice) image = { url: await files.saveFrom(choice.link), alt: '', credit: new URL(choice.link).hostname, page: choice.link };
    else {
      const photo = (await search(data, choice.page)).find((p) => p.id === choice.pick);
      if (!photo) throw new AppError('not_found', 'that photo is no longer offered');
      image = { url: await files.saveFrom(photo.largeUrl), alt: altOf(photo), credit: creditOf(photo), page: photo.page };
    }
  }
  return { card: store.setData(id, { ...data, image: { ...image, own: true } }) };
});
