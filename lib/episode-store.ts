import { EpisodeQuiz, type Episode, type SourceId } from './contract';
import type { Cue } from './core/cues';
import { AppError } from './core/errors';
import { nameOf, topicOf, type FeedItem, type Listed } from './core/episodes';

type Value = string | number | null;
type Row = Record<string, Value>;
interface Tables {
  all: (sql: string, ...args: Value[]) => Row[];
  one: (sql: string, ...args: Value[]) => Row | undefined;
  run: (sql: string, ...args: Value[]) => { changes: number | bigint };
  together: <T>(work: () => T) => T;
  now: () => number;
  kv: (key: string) => string | undefined;
  putKv: (key: string, value: string) => unknown;
}
/** An episode without what was said in it, which only its own page needs. */
export type EpisodeLine = Omit<Episode, 'lines' | 'quiz' | 'stars'>;

const LINE = 'id, source, title, seconds, about, page, at, opened_at, watched_at, score, text_id, saved';
const toLine = (r: Row): EpisodeLine => {
  const source = r.source as SourceId;
  const title = String(r.title);
  const about = String(r.about);
  const named = nameOf({ source, title });
  return {
    id: String(r.id), source, title, ...named, topic: topicOf(named.name, about), seconds: Number(r.seconds), about, page: r.page as string | null, at: Number(r.at),
    openedAt: r.opened_at as number | null, watchedAt: r.watched_at as number | null, score: JSON.parse(String(r.score ?? 'null')) as Episode['score'], textId: r.text_id as string | null, saved: r.saved === 1,
  };
};

/** The episodes of the library, and how far the learner is in them. */
export function episodeStore({ all, one, run, together, now, kv, putKv }: Tables) {
  /** Thousands of titles are read into topics once, not on every visit. */
  let lines: EpisodeLine[] | null = null;
  const changed = () => void (lines = null);
  return {
    changed,
    list: (): EpisodeLine[] => (lines ??= all(`SELECT ${LINE} FROM episodes ORDER BY source, place`).map(toLine)),
    /** The last ones opened whose text is here and was not taken to Structures yet. */
    recent: (): EpisodeLine[] => all(`SELECT ${LINE} FROM episodes WHERE lines IS NOT NULL AND text_id IS NULL AND opened_at IS NOT NULL ORDER BY opened_at DESC LIMIT 3`).map(toLine),
    get(id: string): Episode {
      const row = one('SELECT * FROM episodes WHERE id = ?', id);
      if (!row) throw new AppError('not_found', 'This episode is not in the library.');
      return { ...toLine(row), lines: JSON.parse(String(row.lines ?? 'null')) as Cue[] | null, stars: JSON.parse(String(row.stars)) as number[], quiz: row.quiz === null ? null : EpisodeQuiz.parse(JSON.parse(String(row.quiz))) };
    },
    /** What was said in the episodes that were read so far. */
    said: (): Map<string, Cue[]> => new Map(all('SELECT id, lines FROM episodes WHERE lines IS NOT NULL').map((r) => [String(r.id), JSON.parse(String(r.lines)) as Cue[]])),
    /** Adds the ones that are new, in the order given: before the ones already here, or behind them. Returns how many were new. */
    add(source: SourceId, videos: Listed[], where: 'first' | 'last'): number {
      return together(() => {
        const known = new Set(all('SELECT id FROM episodes').map((r) => String(r.id)));
        const fresh = videos.filter((v) => !known.has(v.id));
        const ends = one('SELECT min(place) AS first, max(place) AS last FROM episodes WHERE source = ?', source);
        const start = where === 'first' ? Number(ends?.first ?? 0) - fresh.length : Number(ends?.last ?? -1) + 1;
        fresh.forEach((v, i) => run('INSERT OR IGNORE INTO episodes (id, source, place, title, seconds) VALUES (?, ?, ?, ?, ?)', v.id, source, start + i, v.title, v.seconds));
        if (fresh.length) changed();
        return fresh.length;
      });
    },
    describe(items: { id: string; item: FeedItem }[]) {
      together(() => items.forEach(({ id, item }) => run('UPDATE episodes SET about = ?, page = ? WHERE id = ?', item.about, item.page, id)));
      changed();
    },
    setLines: (id: string, said: Cue[]) => void run('UPDATE episodes SET lines = ? WHERE id = ?', JSON.stringify(said), id),
    setQuiz: (id: string, quiz: EpisodeQuiz) => void run('UPDATE episodes SET quiz = ? WHERE id = ?', JSON.stringify(quiz), id),
    setAt(id: string, at: number) { run('UPDATE episodes SET at = ?, opened_at = ? WHERE id = ?', Math.round(at), now(), id); changed(); },
    setWatched(id: string) { run('UPDATE episodes SET watched_at = coalesce(watched_at, ?), opened_at = ?, at = 0 WHERE id = ?', now(), now(), id); changed(); },
    setScore(id: string, score: { right: number; of: number }) { run('UPDATE episodes SET score = ? WHERE id = ?', JSON.stringify(score), id); changed(); },
    setText(id: string, textId: string) { run('UPDATE episodes SET text_id = ? WHERE id = ?', textId, id); changed(); },
    setSaved(id: string, saved: boolean) { run('UPDATE episodes SET saved = ? WHERE id = ?', Number(saved), id); changed(); },
    setStars: (id: string, stars: number[]) => void run('UPDATE episodes SET stars = ? WHERE id = ?', JSON.stringify(stars), id),
    /** The one that was left in the middle last. */
    halfway: (): EpisodeLine | null => all(`SELECT ${LINE} FROM episodes WHERE at > 0 AND watched_at IS NULL ORDER BY opened_at DESC LIMIT 1`).map(toLine)[0] ?? null,
    /** When the lists were last looked at for new episodes. */
    checkedAt: (source: SourceId) => Number(kv(`library:${source}`) ?? 0),
    setChecked: (source: SourceId) => void putKv(`library:${source}`, String(now())),
  };
}
