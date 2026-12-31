const OWN_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isOwn = (address: string) => URL.canParse(address) && OWN_HOSTS.has(new URL(address).hostname);

/**
 * Without this, any web page open in the browser could spend the owner's subscription or read their words.
 * `address`: where KiboWeb is on the internet, when it runs on a server. Then it answers there only.
 */
export function isAllowed(host: string | null, origin: string | null, address: URL | null = null): boolean {
  if (address) return host === address.host && (origin === null || origin === address.origin);
  if (!host || !isOwn(`http://${host}`)) return false;
  // Another program on this computer has another port, so the port has to match as well.
  return origin === null || (isOwn(origin) && new URL(origin).host === host);
}

/** What the sign-in page needs. Everything else on a server waits for an account. */
export const isOpenToAll = (path: string) => path === '/login' || path === '/api/login' || path.startsWith('/_next/static/') || ['/logo.svg', '/icon.svg', '/favicon.ico', '/apple-icon.png'].includes(path);
