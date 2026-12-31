import { app } from '@/lib/app';
import { route } from '@/lib/http';

/** Text whose words can be tapped is on the screen. */
export const POST = route(async () => (await app()).readyForWords());
