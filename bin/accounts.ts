// Makes and looks after the accounts of a KiboWeb on a server. Nobody can make one from the site itself.
import { randomInt } from 'node:crypto';
import { accountsFile, openAccounts } from '../lib/accounts';
import { isAppError } from '../lib/core/errors';
import { DATA_DIR, publicAddress } from '../lib/hosted';

const HELP = `
npm run accounts                    who has an account
npm run accounts add <name>         a new account, with a password to pass on
npm run accounts password <name>    a new password, when the old one was forgotten
npm run accounts block <name>       no more signing in; the words stay
npm run accounts unblock <name>     signing in works again
`;

/** Easy to read out and to type: nothing that looks like something else. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newPassword = () => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
const day = (at: number | null) => (at === null ? 'not signed in' : new Date(at).toISOString().slice(0, 10));

const [action = 'list', name = '', ...more] = process.argv.slice(2);
const accounts = openAccounts(accountsFile(DATA_DIR));
try {
  const address = publicAddress();
  const pass = (password: string) => console.log(`\n  Address   ${address?.origin ?? '(set KIBOWEB_ADDRESS in .env first)'}\n  Name      ${name}\n  Password  ${password}\n\nThe password is shown only now. It can be changed in Settings after signing in.`);
  if (action === 'list' && !name) {
    const all = accounts.list();
    if (all.length) console.table(all.map((a) => ({ name: a.name, made: day(a.createdAt), 'last visit': day(a.seenAt), blocked: a.blocked ? 'yes' : '', folder: a.id })));
    else console.log(`No accounts yet.\n${HELP}`);
  } else if (!name || more.length || !['add', 'password', 'block', 'unblock'].includes(action)) {
    console.log(HELP);
    process.exitCode = 1;
  } else if (action === 'add') {
    const password = newPassword();
    await accounts.add(name, password);
    pass(password);
  } else if (action === 'password') {
    const password = newPassword();
    await accounts.reset(name, password);
    pass(password);
  } else {
    accounts.block(name, action === 'block');
    console.log(action === 'block' ? `${name} is signed out and can't sign in.` : `${name} can sign in again.`);
  }
} catch (error) {
  console.error(error instanceof Error && (isAppError(error) || error.message.startsWith('KIBOWEB_')) ? error.message : error);
  process.exitCode = 1;
} finally {
  accounts.close();
}
