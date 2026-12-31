// Fetches an address that someone gave, on a server: never one of the server itself or of the network it is in.
import { lookup, type LookupAddress } from 'node:dns';
import { request as http, type IncomingMessage } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Readable } from 'node:stream';

const inside = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) inside.addSubnet(net, bits, 'ipv4');
/** The ones that lead to an older address inside them, and samples. */
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) inside.addSubnet(net, bits, 'ipv6');
/** All that is given out on the internet. The rest is local, or an older address in disguise. */
const given = new BlockList();
given.addSubnet('2000::', 3, 'ipv6');

export const isPublic = (ip: string): boolean => (isIP(ip) === 4 ? !inside.check(ip, 'ipv4') : isIP(ip) === 6 && given.check(ip, 'ipv6') && !inside.check(ip, 'ipv6'));

const MAX_BYTES = 50 * 1024 * 1024;
const REDIRECTS = 5;
type Allow = (ip: string, port: string) => boolean;
/** Another port on this very server could be one that its firewall hides. */
const usual: Allow = (ip, port) => port === '' && isPublic(ip);

function refuse(): never {
  throw new Error('this address is not on the public internet');
}

/** Looks the name up and connects to that same answer, so that it can't change in between. */
const lookupWith = (allow: (ip: string) => boolean): LookupFunction => (host, options, done) => lookup(host, { ...options, all: true }, (error, found: LookupAddress[]) => {
  if (error) return done(error, '', 0);
  const [first] = found;
  if (!first || !found.every((a) => allow(a.address))) return done(new Error('this address is not on the public internet'), '', 0);
  if (options.all) done(null, found);
  else done(null, first.address, first.family);
});

/** Takes the place of `fetch`, for what KiboWeb uses of it: text or nothing as the body. */
export const createPublicFetch = (allow: Allow = usual, max = MAX_BYTES): typeof fetch => async (input, init = {}) => {
  let url = new URL(String(input));
  let { method = 'GET', body } = init;
  if (body != null && typeof body !== 'string') throw new TypeError('only text can be sent');
  const headers = new Headers(init.headers);
  if (!headers.has('user-agent')) headers.set('user-agent', 'node');
  // It is not unpacked here.
  headers.set('accept-encoding', 'identity');
  for (let left = REDIRECTS; ; left--) {
    const { protocol, port } = url;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (protocol !== 'http:' && protocol !== 'https:') refuse();
    const mayGo = (ip: string) => allow(ip, port);
    // A number is never looked up.
    if (isIP(host) && !mayGo(host)) refuse();
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const asked = (protocol === 'https:' ? https : http)(url, { method, headers: Object.fromEntries(headers), lookup: lookupWith(mayGo), signal: init.signal ?? undefined, agent: false }, resolve);
      asked.on('error', reject);
      asked.end(body ?? undefined);
    });
    const status = response.statusCode ?? 0;
    const next = response.headers.location;
    if ([301, 302, 303, 307, 308].includes(status) && next) {
      response.destroy();
      if (left === 0) throw new Error('too many redirects');
      const to = new URL(next, url);
      if (to.origin !== url.origin) for (const name of ['authorization', 'cookie']) headers.delete(name);
      if (status === 303 || (status < 303 && method === 'POST')) { method = 'GET'; body = null; headers.delete('content-type'); }
      url = to;
      continue;
    }
    let size = 0;
    async function* limited() {
      for await (const chunk of response) {
        size += (chunk as Buffer).length;
        if (size > max) throw new Error('the answer is too large');
        yield new Uint8Array(chunk as Buffer);
      }
    }
    const told = new Headers();
    for (const [name, value] of Object.entries(response.headers)) if (value !== undefined) told.set(name, String(value));
    const empty = [204, 205, 304].includes(status);
    if (empty) response.resume();
    return new Response(empty ? null : (Readable.toWeb(Readable.from(limited())) as unknown as ReadableStream<Uint8Array>), { status, headers: told });
  }
};
export const publicFetch = createPublicFetch();
