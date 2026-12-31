import { app } from '@/lib/app';
import { route } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  const day = new Date().toLocaleDateString('sv');
  return new Response(new Uint8Array((await app()).backup.save()), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="kiboweb-${day}.zip"`, 'cache-control': 'no-store' } });
});
export const POST = route(async (request) => ({ before: (await app()).backup.bring(Buffer.from(await request.arrayBuffer())) }));
