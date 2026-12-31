import { app } from '@/lib/app';
import { route } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async () => (await app()).studio.engine());
export const POST = route(async () => (await app()).studio.getEngine());
