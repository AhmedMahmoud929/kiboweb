import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createPublicFetch, isPublic, publicFetch } from '../lib/public-fetch';
import { fetchLines } from '../lib/library-source';
import { photoFiles } from '../lib/photo-files';

test('only addresses of the public internet count as public', () => {
  for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700::1111']) assert.ok(isPublic(ip), ip);
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:0:1::', 'localhost', ''])
    assert.ok(!isPublic(ip), ip);
});

test('an address inside the network is refused, by number, by name and after a redirect', async () => {
  const seen: string[] = [];
  const server = createServer((request, response) => {
    seen.push(`${request.method} ${request.headers.host} ${request.url}`);
    if (request.url === '/inside') response.writeHead(302, { location: `http://127.0.0.2:${port}/secret` }).end();
    else if (request.url === '/near') response.writeHead(302, { location: '/text' }).end();
    else if (request.url === '/again') response.writeHead(302, { location: '/again' }).end();
    else if (request.url === '/large') response.end('x'.repeat(5000));
    else response.writeHead(200, { 'content-type': 'text/plain' }).end('hello');
  });
  await new Promise<void>((done) => server.listen(0, '0.0.0.0', done));
  const { port }: AddressInfo = server.address() as AddressInfo;
  try {
    for (const url of [`http://127.0.0.1:${port}/text`, `http://localhost:${port}/text`, 'http://127.0.0.1/text', 'http://localhost/text', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/', 'http://169.254.169.254/latest', 'http://1.1.1.1:8080/', 'file:///etc/passwd'])
      await assert.rejects(publicFetch(url), /public internet/, url);
    assert.equal(seen.length, 0);
    // The same code, with one address of this computer standing for the internet.
    const get = createPublicFetch((ip) => ip === '127.0.0.1', 1000);
    const text = await get(`http://127.0.0.1:${port}/near`);
    assert.equal(text.headers.get('content-type'), 'text/plain');
    assert.equal(await text.text(), 'hello');
    await assert.rejects(get(`http://127.0.0.1:${port}/inside`), /public internet/);
    await assert.rejects(get(`http://127.0.0.1:${port}/again`), /too many redirects/);
    await assert.rejects(get(`http://127.0.0.1:${port}/large`).then((r) => r.text()));
    assert.ok(!seen.some((s) => s.includes('/secret')));
    // A name whose addresses are looked up.
    const named = createPublicFetch((ip) => ip === '127.0.0.1' || ip === '::1');
    assert.equal(await (await named(`http://localhost:${port}/text`)).text(), 'hello');
  } finally {
    server.close();
  }
});

test('a photo link and an episode from a copy go through it', async () => {
  const asked: string[] = [];
  const outside = (async (url: string) => { asked.push(url); throw new Error('refused'); }) as unknown as typeof fetch;
  const never = (async () => { throw new Error('the plain fetch was used'); }) as unknown as typeof fetch;
  await assert.rejects(photoFiles('/nowhere', outside).saveFrom('http://10.0.0.1/a.png'));
  const episode = { id: 'x', title: 'Made up', audio: 'https://a.example/a.mp3', lines: null, page: null };
  for (const source of ['slowgerman', 'listening'] as const) await assert.rejects(fetchLines({ ...episode, source, script: 'http://10.0.0.1/in.vtt' }, never, outside));
  await assert.rejects(fetchLines({ ...episode, source: 'bbc', audio: null, script: null, page: 'http://10.0.0.1/page' }, never, outside));
  assert.deepEqual(asked, ['http://10.0.0.1/a.png', 'http://10.0.0.1/in.vtt', 'http://10.0.0.1/in.vtt', 'http://10.0.0.1/page']);
});

test('what proxy.ts leaves out checks who asks by itself', () => {
  for (const file of ['app/api/backup/route.ts', 'app/api/studio/[id]/sound/route.ts', 'app/api/cards/[id]/photo/route.ts']) {
    const handlers = [...readFileSync(file, 'utf8').matchAll(/export const (?:GET|POST|PUT|PATCH|DELETE) = (\w+)\(/g)].map((m) => m[1]);
    assert.ok(handlers.length && handlers.every((h) => h === 'uploadRoute'), file);
  }
});
