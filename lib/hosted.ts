import { join } from 'node:path';

export const DATA_DIR = process.env.KIBOWEB_DATA || join(process.cwd(), 'data');

const isLocal = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

/**
 * The address people open, when KiboWeb runs on a server for several of them (KIBOWEB_ADDRESS). Everybody has to sign in then.
 * Null on one's own computer. A wrong address stops KiboWeb rather than leave it open.
 */
export function publicAddress(value: string | undefined = process.env.KIBOWEB_ADDRESS): URL | null {
  if (!value?.trim()) return null;
  const url = URL.canParse(value.trim()) ? new URL(value.trim()) : null;
  if (!url || (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url.hostname)))) throw new Error('KIBOWEB_ADDRESS has to be the whole address, such as https://kiboweb.example.com');
  return url;
}
