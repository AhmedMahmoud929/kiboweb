import { join } from 'node:path';
import type { createBackup } from './backup';
import { AppError } from './core/errors';
import type { Learning } from './languages';
import type { Store } from './store';

/** Takes a language away only after a copy of everything was kept, so that it can come back. */
export function createLanguages(store: Pick<Store, 'profiles'>, backup: Pick<ReturnType<typeof createBackup>, 'keep'>, dataDir: string) {
  let last: { learning: Learning; copy: string } | null = null;
  return {
    remove(learning: Learning) {
      const copy = backup.keep();
      store.profiles.remove(learning);
      last = { learning, copy };
    },
    /** The one that was taken away last. */
    bringBack() {
      if (!last) throw new AppError('not_found', 'There is no language to bring back.');
      store.profiles.bringBack(last.learning, join(dataDir, last.copy));
      last = null;
    },
  };
}
