// Words written down during the day, before anything is made of them. They are few, so each language has them in one value.
import type { Note } from './contract';
import { normaliseInput } from './core/term';
import type { Learning } from './languages';

interface Tables {
  kv: (key: string) => string | undefined;
  putKv: (key: string, value: string) => void;
  learning: () => Learning;
}
type Kept = Pick<Note, 'id' | 'text' | 'at'>;

export const notesKey = (learning: Learning) => `notes:${learning}`;

export function noteStore({ kv, putKv, learning }: Tables) {
  const list = (): Kept[] => JSON.parse(kv(notesKey(learning())) ?? '[]') as Kept[];
  const save = (notes: Kept[]) => putKv(notesKey(learning()), JSON.stringify(notes));
  return {
    /** The newest first. */
    list,
    /** A word that is on the list already is not written twice. */
    add(words: { text: string; at: number }[]) {
      const notes = list();
      const there = new Set(notes.map((n) => normaliseInput(n.text)));
      for (const { text, at } of words) {
        const key = normaliseInput(text);
        if (!key || there.has(key)) continue;
        there.add(key);
        notes.push({ id: crypto.randomUUID(), text, at });
      }
      save(notes.toSorted((a, b) => b.at - a.at));
    },
    /** Takes these off the list and returns them. */
    take(ids: string[]): Kept[] {
      const notes = list();
      save(notes.filter((n) => !ids.includes(n.id)));
      return notes.filter((n) => ids.includes(n.id));
    },
  };
}
