import { app } from '@/lib/app';
import { MAX_IMAGE } from '@/lib/photo-files';
import { AppError } from '@/lib/core/errors';
import type { Params } from '@/lib/http';
import { readUpTo, uploadRoute } from '@/lib/upload';

export const dynamic = 'force-dynamic';
const partOf = (request: Request) => new URL(request.url).searchParams.get('of');

/** The sound of a song. Without `of`, the voice alone where there is one. */
export const GET = uploadRoute(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { studio } = await app();
  const of = partOf(request);
  return studio.send(id, of === 'sound' || of === 'voice' ? of : studio.state(id).voice ? 'voice' : 'sound', request.headers.get('range'));
});
export const POST = uploadRoute(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { studio, store, files } = await app();
  const of = partOf(request);
  if (of === 'cover') {
    store.songs.get(id);
    const cover = files.save(await readUpTo(request, MAX_IMAGE, 'That photo is larger than 8 MB.'));
    store.songs.setFile(id, 'cover', cover);
    return { cover };
  }
  // Only sound, so that a file can never be opened as a page.
  const type = /^(audio|video)\/[\w.+-]{1,40}$/.exec(new URL(request.url).searchParams.get('type') ?? '')?.[0];
  if ((of !== 'sound' && of !== 'voice') || !type) throw new AppError('bad_request', 'This isn’t a sound file.');
  await studio.keep(id, of, type, request.body);
  return studio.state(id);
});
