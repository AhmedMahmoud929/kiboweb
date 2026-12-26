import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppError } from './core/errors';
import { readZip, writeZip, type Entry } from './core/zip';
import { openStore, type Store } from './store';

const DB = 'kiboweb.db';
const PHOTO = /^photos\/([0-9a-f]{24}\.(?:jpg|png|webp|gif|svg))$/;

/** A copy of everything the learner has here, in one file, and the way back. Keys are never in it. */
export function createBackup(store: Pick<Store, 'copyTo' | 'replaceWith'>, dataDir: string) {
  const photos = join(dataDir, 'photos');
  const inTemp = <T>(work: (dir: string) => T): T => {
    const dir = mkdtempSync(join(dataDir, 'copy-'));
    try { return work(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const photoNames = () => { try { return readdirSync(photos); } catch { return []; } };
  /** Everything as it is now, kept in the data folder. Returns its name. */
  const keep = (): string => {
    const name = `before-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.db`;
    rmSync(join(dataDir, name), { force: true });
    store.copyTo(join(dataDir, name));
    return name;
  };
  return {
    keep,
    save: (): Buffer => inTemp((dir) => {
      const file = join(dir, DB);
      store.copyTo(file);
      const pictures = photoNames().map((n): Entry => ({ name: `photos/${n}`, bytes: readFileSync(join(photos, n)) })).filter((e) => PHOTO.test(e.name));
      return writeZip([{ name: DB, bytes: readFileSync(file) }, ...pictures]);
    }),
    /** What was here before stays in the data folder, under the name that is returned. */
    bring: (zip: Buffer): string => inTemp((dir) => {
      const entries = readZip(zip);
      const db = entries?.find((e) => e.name === DB)?.bytes;
      if (!entries || !db?.subarray(0, 15).equals(Buffer.from('SQLite format 3'))) throw new AppError('bad_request', 'That isn’t a copy made by KiboWeb. Choose the .zip file that “Save a copy” gave you.');
      const file = join(dir, DB);
      writeFileSync(file, db);
      try {
        // Brings the copy to this version.
        openStore(file).close();
      } catch {
        throw new AppError('bad_request', 'This copy can’t be opened. It may come from a newer KiboWeb, or be damaged. Nothing was changed.');
      }
      const before = keep();
      mkdirSync(photos, { recursive: true });
      for (const { name, bytes } of entries) {
        const photo = PHOTO.exec(name)?.[1];
        if (photo) writeFileSync(join(photos, photo), bytes);
      }
      store.replaceWith(file);
      return before;
    }),
  };
}
