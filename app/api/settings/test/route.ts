import { app } from '@/lib/app';
import { JobSetting } from '@/lib/contract';
import { body, route } from '@/lib/http';

export const POST = route(async (request) => (await app()).test(await body(request, JobSetting)));
