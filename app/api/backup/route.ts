import { app } from '@/lib/app';
import { readUpTo, uploadRoute } from '@/lib/upload';

/** Every photo is in it. */
const MAX_COPY = 1024 * 1024 * 1024;

export const dynamic = 'force-dynamic';

export const GET = uploadRoute(async () => {
  const day = new Date().toLocaleDateString('sv');
  return new Response(new Uint8Array((await app()).backup.save()), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="kiboweb-${day}.zip"`, 'cache-control': 'no-store' } });
});
export const POST = uploadRoute(async (request) => {
  const { backup } = await app();
  return { before: backup.bring(await readUpTo(request, MAX_COPY, 'This copy is larger than 1 GB.')) };
});
