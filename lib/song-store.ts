import type { Song, SongCard } from './contract';
import type { Cue } from './core/cues';
import { AppError } from './core/errors';
import type { Learning } from './languages';

type Value = string | number | null;
type Row = Record<string, Value>;
interface Tables {
  all: (sql: string, ...args: Value[]) => Row[];
  one: (sql: string, ...args: Value[]) => Row | undefined;
  run: (sql: string, ...args: Value[]) => { changes: number | bigint };
  now: () => number;
  learning: () => Learning;
}
export type NewSong = Pick<Song, 'title' | 'artist' | 'seconds' | 'video' | 'lines'>;

const CARD = 'id, learning, title, artist, seconds, video, sound, voice, cover, at, opened_at';
const toCard = (r: Row): SongCard => ({
  id: String(r.id), learning: r.learning as Learning, title: String(r.title), artist: String(r.artist), seconds: Number(r.seconds), video: r.video as string | null,
  sound: r.sound as string | null, voice: r.voice as string | null, cover: r.cover as string | null, at: Number(r.at), openedAt: r.opened_at as number | null,
});

/** The songs of the Studio. Their sound is kept in files beside the database. */
export function songStore({ all, one, run, now, learning }: Tables) {
  const set = (id: string, column: string, value: Value) => void run(`UPDATE songs SET ${column} = ? WHERE id = ?`, value, id);
  return {
    list: (): SongCard[] => all(`SELECT ${CARD} FROM songs WHERE learning = ? ORDER BY coalesce(opened_at, created_at) DESC`, learning()).map(toCard),
    get(id: string): Song {
      const row = one('SELECT * FROM songs WHERE id = ?', id);
      if (!row) throw new AppError('not_found', 'This song is not in the Studio any more.');
      return { ...toCard(row), lines: JSON.parse(String(row.lines ?? 'null')) as Cue[] | null, shift: Number(row.shift), stars: JSON.parse(String(row.stars)) as number[], textId: row.text_id as string | null };
    },
    add({ title, artist, seconds, video, lines }: NewSong): string {
      const id = crypto.randomUUID();
      run('INSERT INTO songs (id, learning, title, artist, seconds, video, lines, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, learning(), title, artist, seconds, video, lines && JSON.stringify(lines), now());
      return id;
    },
    /** `sound` and `voice` hold the type of the file that is there, `cover` the address of the picture. */
    setFile: (id: string, which: 'sound' | 'voice' | 'cover', value: string | null) => set(id, which, value),
    setAt(id: string, at: number) { set(id, 'at', Math.round(at)); set(id, 'opened_at', now()); },
    setSeconds: (id: string, seconds: number) => set(id, 'seconds', seconds),
    /** Other lyrics: what was starred and taken from the old ones is not in them. */
    setLines(id: string, lines: Cue[]) { run("UPDATE songs SET lines = ?, stars = '[]', shift = 0, text_id = NULL WHERE id = ?", JSON.stringify(lines), id); },
    setName(id: string, title: string, artist: string) { set(id, 'title', title); set(id, 'artist', artist); },
    setShift: (id: string, shift: number) => set(id, 'shift', shift),
    setStars: (id: string, stars: number[]) => set(id, 'stars', JSON.stringify(stars)),
    setText: (id: string, textId: string) => set(id, 'text_id', textId),
    remove: (id: string) => void run('DELETE FROM songs WHERE id = ?', id),
  };
}
