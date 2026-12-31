import { app } from '@/lib/app';
import { route, type Params } from '@/lib/http';

export const GET = route(async (_request, { params }: Params<'name'>) => {
  const { type, bytes } = (await app()).files.read((await params).name);
  // The name is made from the content, so it never changes.
  // A drawing opened on its own is a page: it may load and run nothing.
  return new Response(bytes, { headers: { 'content-security-policy': "default-src 'none'; sandbox", 'content-type': type, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
});
