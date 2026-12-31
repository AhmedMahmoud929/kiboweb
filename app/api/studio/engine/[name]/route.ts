import { app } from '@/lib/app';
import { route, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (_request, { params }: Params<'name'>) => (await app()).studio.enginePart((await params).name));
