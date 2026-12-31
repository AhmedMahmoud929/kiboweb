import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { accountsFile, folderOf, openAccounts } from '../lib/accounts';
import { isAllowed, isOpenToAll } from '../lib/guard';
import { publicAddress } from '../lib/hosted';

const DAY = 86_400_000;
const PASS = 'four-word-pass';
const WRONG = /name or the password is wrong/;

test('an account signs in with its password, whatever the letters of its name', async () => {
  const accounts = openAccounts(':memory:');
  const made = await accounts.add('Nora', PASS);
  const { token, account } = await accounts.signIn(' nora ', PASS);
  assert.deepEqual(account, made);
  assert.deepEqual(accounts.who(token), made);
  assert.equal(accounts.who(undefined), null);
  assert.equal(accounts.who(`${token}x`), null);
  await assert.rejects(accounts.signIn('Nora', 'another-pass'), WRONG);
  // The same words for a name that isn't there, so that names can't be guessed.
  await assert.rejects(accounts.signIn('Adam', PASS), WRONG);
  accounts.signOut(token);
  assert.equal(accounts.who(token), null);
});

test('names and passwords are checked, and a name is taken once', async () => {
  const accounts = openAccounts(':memory:');
  await accounts.add('Nora', PASS);
  await assert.rejects(accounts.add('NORA', PASS), /already an account/);
  for (const name of ['', 'a b', '../up', '-x']) await assert.rejects(accounts.add(name, PASS), /A name has/);
  await assert.rejects(accounts.add('Adam', 'short'), /at least 8/);
});

test('too many wrong passwords make one account wait, and only that one', async () => {
  let now = 1;
  const accounts = openAccounts(':memory:', () => now);
  await accounts.add('Nora', PASS);
  await accounts.add('Adam', PASS);
  const tries = await Promise.allSettled(Array.from({ length: 12 }, () => accounts.signIn('Nora', 'wrong-pass')));
  assert.equal(tries.filter((t) => t.status === 'rejected' && /Too many/.test(String(t.reason))).length, 2);
  await assert.rejects(accounts.signIn('Nora', PASS), /Too many/);
  await accounts.signIn('Adam', PASS);
  now += 16 * 60_000;
  await accounts.signIn('Nora', PASS);
});

test('a session ends after 90 days without a visit, and a visit renews it', async () => {
  let now = 1;
  const accounts = openAccounts(':memory:', () => now);
  await accounts.add('Nora', PASS);
  const { token } = await accounts.signIn('Nora', PASS);
  now += 80 * DAY;
  assert.ok(accounts.who(token));
  now += 80 * DAY;
  assert.ok(accounts.who(token));
  now += 91 * DAY;
  assert.equal(accounts.who(token), null);
});

test('a new password and a block sign everybody out', async () => {
  const accounts = openAccounts(':memory:');
  await accounts.add('Nora', PASS);
  const one = (await accounts.signIn('Nora', PASS)).token;
  const two = (await accounts.signIn('Nora', PASS)).token;
  await assert.rejects(accounts.change(one, 'not-the-old', 'my-new-pass'), /old password is wrong/);
  await accounts.change(one, PASS, 'my-new-pass');
  assert.ok(accounts.who(one), 'the device where it was changed stays');
  assert.equal(accounts.who(two), null);
  await assert.rejects(accounts.signIn('Nora', PASS), WRONG);
  await accounts.reset('nora', PASS);
  assert.equal(accounts.who(one), null);
  const { token } = await accounts.signIn('Nora', PASS);
  accounts.block('nora', true);
  assert.equal(accounts.who(token), null);
  await assert.rejects(accounts.signIn('Nora', PASS), WRONG);
  accounts.block('nora', false);
  await accounts.signIn('Nora', PASS);
  assert.throws(() => accounts.block('Adam', true), /no account named Adam/);
});

test('another program can make an account while the site is open, and folders differ', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kiboweb-'));
  const site = openAccounts(accountsFile(dir));
  const tool = openAccounts(accountsFile(dir));
  try {
    const nora = await tool.add('Nora', PASS);
    const adam = await tool.add('Adam', PASS);
    const { token } = await site.signIn('Nora', PASS);
    tool.block('Nora', true);
    assert.equal(site.who(token), null);
    assert.notEqual(folderOf(dir, nora), folderOf(dir, adam));
  } finally {
    site.close();
    tool.close();
    rmSync(dir, { recursive: true });
  }
});

test('on a server only its own address is answered', () => {
  const address = publicAddress('https://kibo.example.com/');
  assert.ok(isAllowed('kibo.example.com', null, address));
  assert.ok(isAllowed('kibo.example.com', 'https://kibo.example.com', address));
  assert.ok(!isAllowed('kibo.example.com', 'https://other.example.com', address));
  assert.ok(!isAllowed('kibo.example.com', 'http://kibo.example.com', address));
  assert.ok(!isAllowed('kibo.example.com', 'null', address));
  assert.ok(!isAllowed('127.0.0.1:4600', null, address));
  assert.ok(!isAllowed('kibo.example.com', null), 'without an address it stays on this computer');
});

test('an address that is not safe stops KiboWeb', () => {
  assert.equal(publicAddress(''), null);
  assert.equal(publicAddress(' '), null);
  for (const wrong of ['kibo.example.com', 'http://kibo.example.com', 'ftp://x.y']) assert.throws(() => publicAddress(wrong), /KIBOWEB_ADDRESS/);
  assert.equal(publicAddress('http://localhost:4600')?.host, 'localhost:4600');
});

test('only the sign-in page is open to all', () => {
  for (const path of ['/login', '/api/login', '/_next/static/a.js', '/icon.svg', '/logo.svg']) assert.ok(isOpenToAll(path), path);
  for (const path of ['/', '/login/x', '/api/loginx', '/api/account', '/api/photos/a.jpg', '/settings', '/_next/image']) assert.ok(!isOpenToAll(path), path);
});
