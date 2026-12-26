const OWN_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isOwn = (address: string) => URL.canParse(address) && OWN_HOSTS.has(new URL(address).hostname);

/** Without this, any web page open in the browser could spend the owner's subscription or read their words. */
export function isAllowed(host: string | null, origin: string | null): boolean {
  if (!host || !isOwn(`http://${host}`)) return false;
  // Another program on this computer has another port, so the port has to match as well.
  return origin === null || (isOwn(origin) && new URL(origin).host === host);
}
