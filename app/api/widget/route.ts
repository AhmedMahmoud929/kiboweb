import { app } from '@/lib/app';
import { route } from '@/lib/http';
import { widgetNow } from '@/lib/widget';

export const dynamic = 'force-dynamic';
export const GET = route(async () => ({ app: 'kiboweb', now: widgetNow((await app())) }));
