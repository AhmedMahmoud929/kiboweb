import { EpisodeQuiz, SERIES, type Episode, type SeriesId, type Shadowed, type SourceId, type Took } from './contract';
import type { Cue } from './core/cues';
import { AppError } from './core/errors';
import { nameOf, topicOf, type FeedItem, type Listed } from './core/episodes';
import { coverOf } from './core/pictures';
import { SOURCE_INFO } from './core/sources';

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
/** One in the list of a source. A podcast's feed tells more than a playlist. */
export interface Found extends Listed { about?: string; page?: string | null; audio?: string; image?: string | null; cover?: string | null; script?: string | null; lines?: Cue[] | null; series?: SeriesId | null }
/** An episode without what was said in it, which only its own page needs. */
export type EpisodeLine = Omit<Episode, 'lines' | 'quiz' | 'stars'>;

const LINE = 'id, source, title, seconds, about, page, at, opened_at, watched_at, score, text_id, saved, audio, image, script, series';
const seriesOf = (value: Value): SeriesId | null => (SERIES as readonly string[]).includes(String(value ?? '')) ? value as SeriesId : null;
const toLine = (r: Row): EpisodeLine => {
  const source = r.source as SourceId;
  const title = String(r.title);
  const about = String(r.about);
  const named = nameOf({ source, title });
  const id = String(r.id);
  const audio = r.audio as string | null;
  const series = seriesOf(r.series ?? null);
  const topic = SOURCE_INFO[source].learning === 'en' && source !== 'shows' ? topicOf(named.name, about) : null;
  return {
    id, source, title, ...named, topic, series, audio, script: r.script as string | null,
    image: coverOf({ id, source, name: named.name, topic, audio, image: r.image as string | null }), seconds: Number(r.seconds), about, page: r.page as string | null, at: Number(r.at),
    openedAt: r.opened_at as number | null, watchedAt: r.watched_at as number | null, score: JSON.parse(String(r.score ?? 'null')) as Episode['score'], textId: r.text_id as string | null, saved: r.saved === 1,
  };
};

const among = (sources: SourceId[]) => `source IN (${sources.map(() => '?').join()})`;

/** Said after the speaker as good as whole: a few lines are only a laugh or a name. */
const MOST = 0.9;
const shadowedOf = (r: Row): Shadowed => {
  const said = Number(r.said ?? 0);
  if (r.marked === null || r.marked === undefined) return said === 0 ? 'no' : said >= Number(r.of ?? Infinity) * MOST ? 'done' : 'some';
  return r.marked === 1 ? 'done' : said ? 'some' : 'no';
};
const SAID = 'SELECT episodes.id AS id, marked, json_array_length(episode_shadow.lines) AS said, json_array_length(episodes.lines) AS of FROM episodes LEFT JOIN episode_shadow ON episode_id = episodes.id';

/** The episodes of the library, and how far the learner is in them. */
export function episodeStore({ all, one, run, together, now, kv, putKv }: Tables) {
  /** Thousands of titles are read into topics once, not on every visit. */
  let lines: EpisodeLine[] | null = null;
  const changed = () => void (lines = null);
  return {
    changed,
    list: (): EpisodeLine[] => (lines ??= all(`SELECT ${LINE} FROM episodes ORDER BY source, place`).map(toLine)),
    /** The last ones opened whose text is here and was not taken to Structures yet. */
    recent: (sources: SourceId[]): EpisodeLine[] => all(`SELECT ${LINE} FROM episodes WHERE lines IS NOT NULL AND text_id IS NULL AND opened_at IS NOT NULL AND ${among(sources)} ORDER BY opened_at DESC LIMIT 3`, ...sources).map(toLine),
    get(id: string): Episode {
      const row = one('SELECT * FROM episodes WHERE id = ?', id);
      if (!row) throw new AppError('not_found', 'This episode is not in the library.');
      return { ...toLine(row), lines: JSON.parse(String(row.lines ?? 'null')) as Cue[] | null, stars: JSON.parse(String(row.stars)) as number[], quiz: row.quiz === null ? null : EpisodeQuiz.parse(JSON.parse(String(row.quiz))) };
    },
    /** What was said in the episodes that were read so far. */
    said: (sources: SourceId[]): Map<string, Cue[]> => new Map(all(`SELECT id, lines FROM episodes WHERE lines IS NOT NULL AND ${among(sources)}`, ...sources).map((r) => [String(r.id), JSON.parse(String(r.lines)) as Cue[]])),
    /** Adds the ones that are new, in the order given: before the ones already here, or behind them. Returns how many were new. */
    add(source: SourceId, videos: Found[], where: 'first' | 'last'): number {
      return together(() => {
        const known = new Set(all('SELECT id FROM episodes').map((r) => String(r.id)));
        const fresh = videos.filter((v) => !known.has(v.id));
        const ends = one('SELECT min(place) AS first, max(place) AS last FROM episodes WHERE source = ?', source);
        const start = where === 'first' ? Number(ends?.first ?? 0) - fresh.length : Number(ends?.last ?? -1) + 1;
        fresh.forEach((v, i) => run('INSERT OR IGNORE INTO episodes (id, source, place, title, seconds) VALUES (?, ?, ?, ?, ?)', v.id, source, start + i, v.title, v.seconds));
        // A podcast moves its files, and brings a text later than the sound.
        // The picture of its video, found another time, is better than what the feed sends, mostly its cover.
        for (const { id, about = '', page = null, audio, image = null, cover = null, script = null, lines: said = null } of videos) if (audio) {
          run(`UPDATE episodes SET about = ?, page = ?, audio = ?, image = CASE WHEN image LIKE 'https://i.ytimg.com/%' THEN image ELSE coalesce(?, ?) END, script = ?, lines = coalesce(lines, ?) WHERE id = ?`, about, page, audio, image, cover, script, said && JSON.stringify(said), id);
        }
        for (const { id, about = '', page = null, series = null } of videos) if (series) {
          run('UPDATE episodes SET about = ?, page = ?, series = ? WHERE id = ?', about, page, series, id);
        }
        if (fresh.length || videos.some((v) => v.audio)) changed();
        return fresh.length;
      });
    },
    describe(items: { id: string; item: FeedItem }[]) {
      together(() => items.forEach(({ id, item }) => run('UPDATE episodes SET about = ?, page = ? WHERE id = ?', item.about, item.page, id)));
      changed();
    },
    setImages(images: { id: string; image: string }[]) {
      together(() => images.forEach(({ id, image }) => run('UPDATE episodes SET image = ? WHERE id = ?', image, id)));
      changed();
    },
    /** A podcast from before pictures and covers were looked for. */
    bare: (source: SourceId): boolean => one('SELECT 1 FROM episodes WHERE source = ? AND audio IS NOT NULL AND image IS NULL LIMIT 1', source) !== undefined,
    setLines: (id: string, said: Cue[]) => void run('UPDATE episodes SET lines = ? WHERE id = ?', JSON.stringify(said), id),
    setQuiz: (id: string, quiz: EpisodeQuiz) => void run('UPDATE episodes SET quiz = ? WHERE id = ?', JSON.stringify(quiz), id),
    setAt(id: string, at: number) { run('UPDATE episodes SET at = ?, opened_at = ? WHERE id = ?', Math.round(at), now(), id); changed(); },
    setWatched(id: string) { run('UPDATE episodes SET watched_at = coalesce(watched_at, ?), opened_at = ?, at = 0 WHERE id = ?', now(), now(), id); changed(); },
    /** Marked by hand, or taken back. */
    setFinished(id: string, on: boolean) {
      if (on) run('UPDATE episodes SET watched_at = coalesce(watched_at, ?), opened_at = coalesce(opened_at, ?), at = 0 WHERE id = ?', now(), now(), id);
      else run('UPDATE episodes SET watched_at = NULL WHERE id = ?', id);
      changed();
    },
    /** A sentence, by its place, was said after the speaker. */
    addShadowed(id: string, line: number) {
      run('INSERT OR IGNORE INTO episode_shadow (episode_id) VALUES (?)', id);
      run("UPDATE episode_shadow SET lines = json_insert(lines, '$[#]', ?) WHERE episode_id = ? AND NOT EXISTS (SELECT 1 FROM json_each(lines) WHERE value = ?)", line, id, line);
    },
    setShadowed: (id: string, on: boolean) => void run('INSERT INTO episode_shadow (episode_id, marked) VALUES (?, ?) ON CONFLICT (episode_id) DO UPDATE SET marked = excluded.marked', id, Number(on)),
    shadowed(id: string): { said: number; lines: number; is: Shadowed } {
      const row = one(`${SAID} WHERE episodes.id = ?`, id) ?? {};
      return { said: Number(row.said ?? 0), lines: Number(row.of ?? 0), is: shadowedOf(row) };
    },
    /** What was done with every episode that was opened. */
    took(): Map<string, Took> {
      const words = new Map(all("SELECT episode_id, json_group_array(coalesce(term, input) ORDER BY created_at) AS terms FROM episode_words JOIN cards ON cards.id = card_id WHERE status <> 'failed' GROUP BY episode_id").map((r) => [String(r.episode_id), JSON.parse(String(r.terms)) as string[]]));
      const found = new Map(all('SELECT episodes.id AS id, count(*) AS n FROM episodes JOIN structures ON structures.text_id = episodes.text_id WHERE removed = 0 GROUP BY episodes.id').map((r) => [String(r.id), Number(r.n)]));
      return new Map(all(`${SAID} WHERE opened_at IS NOT NULL`).map((r) => {
        const id = String(r.id);
        return [id, { words: words.get(id) ?? [], structures: found.get(id) ?? 0, shadowed: shadowedOf(r) }];
      }));
    },
    setScore(id: string, score: { right: number; of: number }) { run('UPDATE episodes SET score = ? WHERE id = ?', JSON.stringify(score), id); changed(); },
    setText(id: string, textId: string) { run('UPDATE episodes SET text_id = ? WHERE id = ?', textId, id); changed(); },
    setSaved(id: string, saved: boolean) { run('UPDATE episodes SET saved = ? WHERE id = ?', Number(saved), id); changed(); },
    setStars: (id: string, stars: number[]) => void run('UPDATE episodes SET stars = ? WHERE id = ?', JSON.stringify(stars), id),
    /** The one that was left in the middle last. */
    halfway: (sources: SourceId[]): EpisodeLine | null => all(`SELECT ${LINE} FROM episodes WHERE at > 0 AND watched_at IS NULL AND ${among(sources)} ORDER BY opened_at DESC LIMIT 1`, ...sources).map(toLine)[0] ?? null,
    /** When the lists were last looked at for new episodes. */
    checkedAt: (source: SourceId) => Number(kv(`library:${source}`) ?? 0),
    setChecked: (source: SourceId) => void putKv(`library:${source}`, String(now())),
  };
}
