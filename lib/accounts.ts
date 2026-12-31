// Who may use a KiboWeb on a server. Each account has its own folder of data, and nothing in it is shared with another.
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AppError } from './core/errors';
import { DATA_DIR } from './hosted';

export interface Account { id: string; name: string }
export interface AccountInfo extends Account { createdAt: number; seenAt: number | null; blocked: boolean }

export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 200;
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._-]{0,39}$/u;

const DAY = 86_400_000;
/** Without a visit for this long, one signs in again. */
const SESSION = 90 * DAY;
/** Wrong passwords in a row before an account has to wait. */
const TRIES = 10;
const WAIT = 15 * 60_000;

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((done, fail) => scrypt(password.normalize('NFC'), salt, 32, COST, (error, key) => (error ? fail(error) : done(key))));
async function hashOf(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}
async function isRight(password: string, hash: string): Promise<boolean> {
  const [salt = '', key = ''] = hash.split(':');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'));
}
/** Only this is kept, so that whoever reads the file can't sign in with it. */
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const keyOf = (name: string) => name.trim().normalize('NFC').toLowerCase();

function checked(password: string): string {
  if (password.length < PASSWORD_MIN) throw new AppError('bad_request', `A password needs at least ${PASSWORD_MIN} characters.`);
  if (password.length > PASSWORD_MAX) throw new AppError('bad_request', 'This password is too long.');
  return password;
}

export function openAccounts(file: string, now: () => number = Date.now) {
  if (file !== ':memory:') {
    mkdirSync(dirname(file), { recursive: true });
    // Other users of the server have no business in there.
    chmodSync(dirname(file), 0o700);
  }
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, blocked INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, seen_at INTEGER NOT NULL);`);
  type Row = Record<string, string | number | null>;
  const byName = (name: string) => db.prepare('SELECT * FROM accounts WHERE key = ?').get(keyOf(name)) as Row | undefined;
  const known = (name: string): Row => {
    const row = byName(name);
    if (!row) throw new AppError('not_found', `There is no account named ${name}.`);
    return row;
  };
  const endAll = (id: string, but = '') => db.prepare('DELETE FROM sessions WHERE account = ? AND token <> ?').run(id, but);

  const tries = new Map<string, { count: number; until: number }>();
  /** Counted before the password is looked at, so that many tries at once don't slip through. Names that don't exist share one count. */
  const countTry = (id: string) => {
    const before = tries.get(id);
    const one = before && before.until > now() ? before : { count: 0, until: now() + WAIT };
    if (one.count >= TRIES) throw new AppError('bad_request', 'Too many wrong tries. Wait 15 minutes, then try again.');
    one.count++;
    tries.set(id, one);
  };
  /** Takes as long for a name that doesn't exist. */
  const nobody = hashOf(randomUUID());

  return {
    async add(name: string, password: string): Promise<Account> {
      const shown = name.trim().normalize('NFC');
      if (!NAME.test(shown)) throw new AppError('bad_request', 'A name has letters, numbers, dots or dashes, and no spaces.');
      if (byName(shown)) throw new AppError('bad_request', `There is already an account named ${shown}.`);
      const hash = await hashOf(checked(password));
      const id = randomUUID();
      db.prepare('INSERT INTO accounts (id, name, key, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, shown, keyOf(shown), hash, now());
      return { id, name: shown };
    },
    list: (): AccountInfo[] => (db.prepare('SELECT a.*, (SELECT max(seen_at) FROM sessions WHERE account = a.id) AS seen FROM accounts a ORDER BY created_at').all() as Row[])
      .map((r) => ({ id: String(r.id), name: String(r.name), createdAt: Number(r.created_at), seenAt: r.seen === null ? null : Number(r.seen), blocked: r.blocked === 1 })),
    /** A new password from whoever runs the server. Everybody who was signed in with the old one is out. */
    async reset(name: string, password: string) {
      const id = String(known(name).id);
      const hash = await hashOf(checked(password));
      db.prepare('UPDATE accounts SET hash = ? WHERE id = ?').run(hash, id);
      endAll(id);
    },
    /** The words of a blocked account stay. */
    block(name: string, blocked: boolean) {
      const id = String(known(name).id);
      db.prepare('UPDATE accounts SET blocked = ? WHERE id = ?').run(blocked ? 1 : 0, id);
      if (blocked) endAll(id);
    },
    /** Returns what the browser keeps. */
    async signIn(name: string, password: string): Promise<{ token: string; account: Account }> {
      const row = byName(name);
      const id = row ? String(row.id) : '?';
      countTry(id);
      const right = password.length <= PASSWORD_MAX && await isRight(password, row ? String(row.hash) : await nobody);
      // It may have been blocked, or have got another password, in the meantime.
      const still = row && byName(name);
      if (!right || !still || still.hash !== row.hash || still.blocked === 1) throw new AppError('bad_request', 'The name or the password is wrong.');
      tries.delete(id);
      const token = randomBytes(32).toString('base64url');
      db.prepare('DELETE FROM sessions WHERE seen_at < ?').run(now() - SESSION);
      db.prepare('INSERT INTO sessions (token, account, seen_at) VALUES (?, ?, ?)').run(tokenHash(token), id, now());
      return { token, account: { id, name: String(row.name) } };
    },
    who(token: string | undefined): Account | null {
      if (!token) return null;
      const hash = tokenHash(token);
      const row = db.prepare('SELECT a.id, a.name, s.seen_at FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.token = ? AND a.blocked = 0 AND s.seen_at >= ?').get(hash, now() - SESSION) as Row | undefined;
      if (!row) return null;
      if (now() - Number(row.seen_at) > DAY / 24) db.prepare('UPDATE sessions SET seen_at = ? WHERE token = ?').run(now(), hash);
      return { id: String(row.id), name: String(row.name) };
    },
    signOut: (token: string) => void db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash(token)),
    /** By the person themselves. Their other devices have to sign in again. */
    async change(token: string, old: string, next: string) {
      const row = db.prepare('SELECT a.id, a.hash FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.token = ?').get(tokenHash(token)) as Row | undefined;
      if (!row) throw new AppError('signed_out', 'Sign in again.');
      checked(next);
      const id = String(row.id);
      countTry(id);
      if (old.length > PASSWORD_MAX || !await isRight(old, String(row.hash))) throw new AppError('bad_request', 'The old password is wrong.');
      tries.delete(id);
      const hash = await hashOf(next);
      if (db.prepare('UPDATE accounts SET hash = ? WHERE id = ? AND hash = ?').run(hash, id, String(row.hash)).changes === 0) throw new AppError('bad_request', 'The password was changed in the meantime.');
      endAll(id, tokenHash(token));
    },
    close: () => db.close(),
  };
}
export type Accounts = ReturnType<typeof openAccounts>;

export const accountsFile = (dataDir: string) => join(dataDir, 'accounts.db');
export const folderOf = (dataDir: string, { id }: Account) => join(dataDir, 'accounts', id);

// One copy for every bundle, as in app.ts: it counts the wrong tries.
const shared = globalThis as typeof globalThis & { kibowebAccounts?: Accounts };
export const accounts = () => (shared.kibowebAccounts ??= openAccounts(accountsFile(DATA_DIR)));
