import { app } from '@/lib/app';
import { route, type Params } from '@/lib/http';

export const GET = route(async (_request, { params }: Params<'name'>) => {
  const { type, bytes } = app().files.read((await params).name);
  // The name is made from the content, so it never changes.
  return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
});
