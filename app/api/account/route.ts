import { z } from 'zod';
import { accounts } from '@/lib/accounts';
import { AppError } from '@/lib/core/errors';
import { publicAddress } from '@/lib/hosted';
import { body, route } from '@/lib/http';
import { keepToken, readToken } from '@/lib/session';

async function session() {
  const address = publicAddress();
  const token = await readToken();
  if (!address || !token) throw new AppError('not_found', 'KiboWeb on your own computer has no accounts.');
  return { address, token };
}

/** Another password. */
export const PATCH = route(async (request) => {
  const { token } = await session();
  const { old, next } = await body(request, z.object({ old: z.string(), next: z.string() }));
  await accounts().change(token, old, next);
});
/** Signs out on this device. */
export const DELETE = route(async () => {
  const { address, token } = await session();
  accounts().signOut(token);
  await keepToken(address);
});
