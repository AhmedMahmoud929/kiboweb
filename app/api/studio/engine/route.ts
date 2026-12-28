import { app } from '@/lib/app';
import { route } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async () => app().studio.engine());
export const POST = route(async () => app().studio.getEngine());
