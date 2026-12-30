import { readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { Note } from './contract';
import { parseWords } from './core/answers';
import type { Store } from './store';

/** The quick note by the clock of Windows (desktop/note) works while KiboWeb is closed: it leaves each word as a text file in data/notes, and they are collected here. */
export function createNotes(store: Pick<Store, 'notes' | 'find'>, dataDir: string) {
  const folder = join(dataDir, 'notes');
  const collect = () => {
    let names: string[];
    try { names = readdirSync(folder).filter((name) => name.endsWith('.txt')); } catch { return; }
    const read = names.flatMap((name) => {
      const file = join(folder, name);
      // One that is still held by another program is read the next time.
      try { return [{ file, at: Math.round(statSync(file).mtimeMs), text: readFileSync(file, 'utf8').replace(/^\uFEFF/, '') }]; } catch { return []; }
    });
    if (!read.length) return;
    store.notes.add(read.flatMap(({ text, at }) => parseWords(text).map((word) => ({ text: word, at }))));
    // Only after they are saved. A file that stays is known by its word.
    for (const { file } of read) try { unlinkSync(file); } catch { /* the next time */ }
  };
  return {
    list(): Note[] {
      collect();
      return store.notes.list().map((note) => ({ ...note, have: store.find(note.text)?.id ?? null }));
    },
  };
}
