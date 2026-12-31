import { z } from 'zod';
import { accounts } from '@/lib/accounts';
import { AppError } from '@/lib/core/errors';
import { publicAddress } from '@/lib/hosted';
import { body, route } from '@/lib/http';
import { keepToken } from '@/lib/session';

export const POST = route(async (request) => {
  const address = publicAddress();
  if (!address) throw new AppError('not_found', 'KiboWeb on your own computer has no accounts.');
  const { name, password } = await body(request, z.object({ name: z.string(), password: z.string() }));
  const { token, account } = await accounts().signIn(name, password);
  await keepToken(address, token);
  return { id: account.id };
});
