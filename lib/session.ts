import { cookies } from 'next/headers';
import { accounts, type Account } from './accounts';
import { publicAddress } from './hosted';

/** Under https the browser itself makes sure that no other site can set the cookie. */
export const sessionCookie = (address: URL) => (address.protocol === 'https:' ? '__Host-kiboweb' : 'kiboweb');
/** The longest a browser allows; the server ends a session much earlier. */
const COOKIE_AGE = 400 * 86_400;

export async function readToken(): Promise<string | undefined> {
  const address = publicAddress();
  return address ? (await cookies()).get(sessionCookie(address))?.value : undefined;
}
/** Whose request this is. Null when nobody is signed in, and on one's own computer. */
export const signedIn = async (): Promise<Account | null> => (publicAddress() ? accounts().who(await readToken()) : null);

/** Without a token the cookie is taken away. */
export async function keepToken(address: URL, token?: string) {
  (await cookies()).set(sessionCookie(address), token ?? '', { httpOnly: true, secure: address.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: token ? COOKIE_AGE : 0 });
}
