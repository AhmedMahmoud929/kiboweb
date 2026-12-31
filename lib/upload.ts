import { accounts } from './accounts';
import { AppError } from './core/errors';
import { isAllowed } from './guard';
import { publicAddress } from './hosted';
import { route } from './http';
import { readToken } from './session';

/**
 * A route that takes large files. Next keeps the whole body in memory before proxy.ts can refuse it, so these routes are left out there
 * (`matcher`) and ask the same questions here, before anything is read. A new one belongs in both places.
 */
export function uploadRoute<A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<unknown>) {
  const run = route(handler);
  return async (request: Request, ...args: A): Promise<Response> => {
    const refuse = async (status: number, error: string, message?: string) => {
      // Otherwise what is still being sent would be collected.
      await request.body?.cancel().catch(() => {});
      return Response.json({ error, message }, { status, headers: { connection: 'close' } });
    };
    const address = publicAddress();
    if (!isAllowed(request.headers.get('host'), request.headers.get('origin'), address)) return refuse(403, 'forbidden');
    if (address && !accounts().who(await readToken())) return refuse(401, 'signed_out', 'Sign in again.');
    return run(request, ...args);
  };
}

/** The whole body, unless it is larger than `max`. */
export async function readUpTo(request: Request, max: number, message: string): Promise<Buffer<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) throw new AppError('bad_request', message);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
