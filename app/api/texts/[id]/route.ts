import { z } from 'zod';
import { app } from '@/lib/app';
import { body, route, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';
const state = async (id: string) => (await app()).structures.state(id, (await app()).store.settings().jobs.write.provider);

export const GET = route(async (_request, { params }: Params<'id'>) => state((await params).id));
export const POST = route(async (request, { params }: Params<'id'>) => {
  const { id } = await params;
  const { store, structures } = await app();
  const action = await body(request, z.object({ do: z.enum(['read', 'retry']) }));
  // Reading again finds structures that were not found before.
  if (action.do === 'read') store.structures.reread(id);
  else store.structures.retry(id);
  structures.start();
  return state(id);
});
export const DELETE = route(async (_request, { params }: Params<'id'>) => (await app()).store.structures.removeText((await params).id));
