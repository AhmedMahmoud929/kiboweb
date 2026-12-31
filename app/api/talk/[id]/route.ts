import { app } from '@/lib/app';
import { route, type Params } from '@/lib/http';

/** Begins it, again after it was finished, or goes on where it was left. */
export const POST = route(async (_request, { params }: Params<'id'>) => (await app()).store.talks.begin((await params).id));
export const DELETE = route(async (_request, { params }: Params<'id'>) => (await app()).store.talks.remove((await params).id));
