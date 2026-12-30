import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Card } from 'ts-fsrs';
import { CardData, EASY_AFTER, SETUP_STEPS, Settings, type Around, type CardImage, type Activity, type Counted, type CardError, type CardRow, type CheckResult, type Phrase, type QueueItem, type Rating, type Said, type SetupStep, type Situation, type Strength, type StudyToday, type TakenWord, type Usage, type UsageRow, type WordFacts, type Worth } from './contract';
import { minutesFor, shareOf, USUAL, type Cards } from './core/limits';
import { AppError } from './core/errors';
import type { Photo } from './core/deps';
import { DRAWN, isOwn } from './core/drawing';
import { explainedCard } from './core/explained';
import { isFrame } from './core/frame';
import type { Learning, Native } from './languages';
import { newCard, ratingPreview, readCard, schedule } from './core/schedule';
import { normaliseInput } from './core/term';
import { isFormOf } from './core/words';
import { dayNumber, endOfDay, finishDay, paceOf, weekStart } from './days';
import { gameStore } from './game-store';
import { episodeStore } from './episode-store';
import { noteStore } from './note-store';
import { songStore } from './song-store';
import { ownIn, ownOf, profileStore, withHome } from './profile-store';
import { storyStore } from './story-store';
import { structureStore } from './structure-store';
import { talkStore } from './talk-store';
import { PROVIDER_INFO, type KeyName } from './providers';

/** Columns to add to each table where they are not there yet. */
type Missing = Record<string, Record<string, string>>;

/** One entry per version of the tables. Never change an entry that was released; add another. */
const MIGRATIONS: (string | Missing)[] = [`
  CREATE TABLE cards (
    id TEXT PRIMARY KEY, input TEXT NOT NULL, context TEXT,
    status TEXT NOT NULL, error TEXT, detail TEXT, corrected TEXT,
    term TEXT, data TEXT, fsrs TEXT NOT NULL, due INTEGER NOT NULL,
    reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, last_verdict TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX cards_due ON cards (status, due);
  CREATE INDEX cards_term ON cards (term);
  CREATE TABLE reviews (
    id INTEGER PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    at INTEGER NOT NULL, rating TEXT NOT NULL, verdict TEXT, answer TEXT NOT NULL, result TEXT,
    base TEXT NOT NULL
  );
  CREATE INDEX reviews_card ON reviews (card_id, at);
  CREATE TABLE activity (id INTEGER PRIMARY KEY, day INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, seconds INTEGER NOT NULL);
  CREATE INDEX activity_day ON activity (day);
  CREATE TABLE done_days (day INTEGER PRIMARY KEY);
  CREATE TABLE photo_searches (q TEXT PRIMARY KEY, photos TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`, `
  CREATE TABLE lookups (word TEXT NOT NULL, sentence TEXT NOT NULL, term TEXT NOT NULL, ar TEXT NOT NULL, PRIMARY KEY (word, sentence));
  ALTER TABLE cards DROP COLUMN corrected;
  ALTER TABLE cards DROP COLUMN last_verdict;
  ALTER TABLE reviews DROP COLUMN base;
  -- Cards of the first version have another shape: their words are kept and the cards are made again.
  UPDATE cards SET status = 'queued', error = NULL, detail = NULL, data = NULL WHERE data IS NOT NULL;
`, `
  ALTER TABLE cards ADD COLUMN learning TEXT NOT NULL DEFAULT 'en';
  ALTER TABLE activity ADD COLUMN learning TEXT NOT NULL DEFAULT 'en';
  UPDATE cards SET data = json_set(replace(replace(data, '"ar":', '"native":'), '"en":', '"target":'), '$.learning', 'en', '$.native', 'arz') WHERE data IS NOT NULL;
  -- Only a memory of what the AI said, so it can start again.
  DROP TABLE lookups;
  CREATE TABLE lookups (learning TEXT NOT NULL, native TEXT NOT NULL, word TEXT NOT NULL, sentence TEXT NOT NULL, term TEXT NOT NULL, meaning TEXT NOT NULL, PRIMARY KEY (learning, native, word, sentence));
`,
// 4: a word its learner says is right, although the AI did not know it.
`ALTER TABLE cards ADD COLUMN sure INTEGER NOT NULL DEFAULT 0`,
// 5: sentence structures, and the texts they were found in.
`
  CREATE TABLE texts (
    id TEXT PRIMARY KEY, learning TEXT NOT NULL, title TEXT NOT NULL, level TEXT, text TEXT NOT NULL,
    status TEXT NOT NULL, known TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL
  );
  CREATE TABLE structures (
    id TEXT PRIMARY KEY, text_id TEXT NOT NULL REFERENCES texts(id) ON DELETE CASCADE, learning TEXT NOT NULL, position INTEGER NOT NULL,
    frame TEXT NOT NULL, found TEXT NOT NULL, lesson TEXT, status TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0,
    right_count INTEGER NOT NULL DEFAULT 0, best TEXT, card_id TEXT REFERENCES cards(id) ON DELETE SET NULL, created_at INTEGER NOT NULL
  );
  CREATE INDEX structures_text ON structures (text_id);
  CREATE INDEX structures_card ON structures (card_id);
`,
// 6: what the AI used, and new situations for cards that became easy. `past` holds the situations that were replaced.
`
  CREATE TABLE usage (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, day INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, tool TEXT NOT NULL, input INTEGER, output INTEGER, cost REAL);
  CREATE INDEX usage_day ON usage (day);
  INSERT INTO kv VALUES ('usageSince', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
  ALTER TABLE cards ADD COLUMN fresh_from INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE cards ADD COLUMN past TEXT NOT NULL DEFAULT '[]';
`,
// 7: the video a text comes from, with its captions and their times.
'ALTER TABLE texts ADD COLUMN video TEXT',
// 8: the daily stories. `plan` is what the writer means to do; it is never shown.
`
  CREATE TABLE stories (
    id TEXT PRIMARY KEY, learning TEXT NOT NULL, native TEXT NOT NULL, level TEXT NOT NULL, title TEXT NOT NULL,
    genre TEXT NOT NULL, total INTEGER NOT NULL, plan TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE chapters (
    id TEXT PRIMARY KEY, story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE, number INTEGER NOT NULL,
    data TEXT NOT NULL, created_at INTEGER NOT NULL, read_at INTEGER, score TEXT, UNIQUE (story_id, number)
  );
`,
// 9: what was done on each day, its three tasks, and the badges. `full` is 1 when all tasks were done and 2 once that was celebrated.
`
  CREATE TABLE days (
    day INTEGER PRIMARY KEY, reviews INTEGER NOT NULL DEFAULT 0, clean INTEGER NOT NULL DEFAULT 0, aloud INTEGER NOT NULL DEFAULT 0, sentences INTEGER NOT NULL DEFAULT 0,
    focus INTEGER NOT NULL DEFAULT 0, tasks TEXT, full INTEGER NOT NULL DEFAULT 0, cheered INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE badges (id TEXT PRIMARY KEY, day INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
  INSERT INTO days (day, reviews, clean)
    SELECT CAST(strftime('%s', at / 1000, 'unixepoch', 'localtime') AS INTEGER) / 86400 AS d, count(*), sum(verdict IS 'correct') FROM reviews GROUP BY d;
`,
// 10: the library. Episodes are listed by `place`, the newest first.
`
  CREATE TABLE episodes (
    id TEXT PRIMARY KEY, source TEXT NOT NULL, place INTEGER NOT NULL, title TEXT NOT NULL, seconds INTEGER NOT NULL,
    about TEXT NOT NULL DEFAULT '', page TEXT, lines TEXT, quiz TEXT, at INTEGER NOT NULL DEFAULT 0,
    opened_at INTEGER, watched_at INTEGER, score TEXT, text_id TEXT REFERENCES texts(id) ON DELETE SET NULL
  );
  CREATE INDEX episodes_place ON episodes (source, place);
`,
// 11: words left out of the reviews, episodes kept for later with their starred sentences, and study that was logged a day late (it adds hours, not a streak day).
`
  ALTER TABLE cards ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE episodes ADD COLUMN saved INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE episodes ADD COLUMN stars TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE activity ADD COLUMN late INTEGER NOT NULL DEFAULT 0;
`,
// 12: sentences said after the original, for the badges.
`
  ALTER TABLE days ADD COLUMN shadowed INTEGER NOT NULL DEFAULT 0;
`,
// 13: speaking and writing: the scenes, each time one was done, and the mistakes to say right.
`
  CREATE TABLE talks (
    id TEXT PRIMARY KEY, learning TEXT NOT NULL, native TEXT NOT NULL, level TEXT NOT NULL, kind TEXT NOT NULL,
    own INTEGER NOT NULL DEFAULT 0, scene TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE talk_rounds (
    id TEXT PRIMARY KEY, talk_id TEXT NOT NULL REFERENCES talks(id) ON DELETE CASCADE, number INTEGER NOT NULL, turns TEXT NOT NULL,
    reached TEXT NOT NULL DEFAULT '[]', over INTEGER NOT NULL DEFAULT 0, ideas TEXT NOT NULL DEFAULT '[]', seconds INTEGER NOT NULL DEFAULT 0,
    review TEXT, created_at INTEGER NOT NULL, done_at INTEGER, UNIQUE (talk_id, number)
  );
  CREATE TABLE slips (
    id TEXT PRIMARY KEY, learning TEXT NOT NULL, native TEXT NOT NULL, kind TEXT NOT NULL, said TEXT NOT NULL, better TEXT NOT NULL,
    wrong TEXT NOT NULL, repaired TEXT NOT NULL, why TEXT NOT NULL, right_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, next_at INTEGER
  );
  CREATE INDEX slips_next ON slips (learning, next_at);
`,
// 14: podcasts in the library: where an episode's audio, picture and text are.
`
  ALTER TABLE episodes ADD COLUMN audio TEXT;
  ALTER TABLE episodes ADD COLUMN image TEXT;
  ALTER TABLE episodes ADD COLUMN script TEXT;
`,
// 15: a tapped word keeps its type, the level of that meaning, and its topic.
`
  ALTER TABLE lookups ADD COLUMN pos TEXT;
  ALTER TABLE lookups ADD COLUMN cefr TEXT;
  ALTER TABLE lookups ADD COLUMN topic TEXT;
`,
// 16: YouTube videos of TV shows and cartoons, tagged by the show they come from.
// Before the two were put in order this one was 15 for a while, and such data has no columns of the other 15: 17 adds them.
{ episodes: { series: 'TEXT' } },
{ lookups: { pos: 'TEXT', cefr: 'TEXT', topic: 'TEXT' } },
// 18: the songs of the Studio. `sound` and `voice` are the types of their files, `shift` moves the lyrics in time.
`
  CREATE TABLE songs (
    id TEXT PRIMARY KEY, learning TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, seconds REAL NOT NULL, video TEXT, sound TEXT, voice TEXT, cover TEXT,
    lines TEXT, shift REAL NOT NULL DEFAULT 0, stars TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, opened_at INTEGER, text_id TEXT REFERENCES texts(id) ON DELETE SET NULL
  );
`,
// 19: whether a tapped word is worth learning, as JSON.
{ lookups: { worth: 'TEXT' } },
// 20: the cover of a story: the address of its drawing. Empty when none could be drawn, null while it is still to be drawn.
{ stories: { cover: 'TEXT' } },
// 21: what was done with an episode: the words added from it, and the sentences said after it. `marked` is what the learner said by hand.
// Words from before are found by the sentence they were added with.
`
  CREATE TABLE IF NOT EXISTS episode_words (card_id TEXT PRIMARY KEY, episode_id TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS episode_words_episode ON episode_words (episode_id);
  CREATE TABLE IF NOT EXISTS episode_shadow (episode_id TEXT PRIMARY KEY, lines TEXT NOT NULL DEFAULT '[]', marked INTEGER);
  INSERT OR IGNORE INTO episode_words (card_id, episode_id)
    SELECT cards.id, episodes.id FROM cards JOIN episodes ON episodes.opened_at IS NOT NULL AND episodes.lines IS NOT NULL
    WHERE length(cards.context) >= 12 AND EXISTS (SELECT 1 FROM json_each(episodes.lines) WHERE instr(json_extract(value, '$.text'), cards.context) > 0)
    ORDER BY episodes.opened_at;
`,
];

const claudeCode = PROVIDER_INFO['claude-code'].defaults;
export const DEFAULTS: Settings = {
  jobs: {
    write: { provider: 'claude-code', model: claudeCode.write },
    check: { provider: 'claude-code', model: claudeCode.check },
    photo: { provider: 'claude-code', model: claudeCode.photo },
  },
  learning: 'en', native: 'arz', home: 'arz', level: 'B1', goal: 'B2', goalHours: 200, minutesBefore: 0, dailyMinutes: 10, newPerDay: USUAL.new, reviewsPerDay: USUAL.reviews, voice: 'normal', sounds: true,
};

type Row = Record<string, string | number | null>;

/** Words that were forgotten most often, as many as Progress names. */
const HARDEST = 5;
/** Days between reviews after which a word counts as known. */
const KNOWN_AFTER = 21;
const strengthOf = (r: Row): Strength => (Number(r.reps) === 0 ? 'new' : readCard(String(r.fsrs)).scheduled_days >= KNOWN_AFTER ? 'known' : 'learning');
const readRow = (r: Row): CardRow => ({
  id: String(r.id), input: String(r.input), context: r.context as string | null,
  status: r.status as CardRow['status'], error: r.error as CardError | null, detail: r.detail as string | null, sure: r.sure === 1,
  data: r.data === null ? null : CardData.parse(JSON.parse(String(r.data))),
  learning: r.learning as Learning, due: Number(r.due), reps: Number(r.reps), lapses: Number(r.lapses), strength: strengthOf(r), paused: r.paused === 1, createdAt: Number(r.created_at),
});

/** A finished card that gets new situations. `saved` is its text in the database, to see whether it changed. */
export interface EasyCard { id: string; data: CardData; past: Situation[]; saved: string }
const PAST_KEPT = 12;

const TICK_MAX = 60;
const DAY = 86_400_000;

const NO_FACTS = "data IS NOT NULL AND json_extract(data, '$.facts') IS NULL AND term NOT LIKE '%[%'";
const NO_PICTURE = "json_extract(data, '$.image') IS NULL";
const IS_DRAWN = `json_extract(data, '$.image.credit') = '${DRAWN}'`;

/** What is needed to take a grade back. */
interface LastGrade { review: number; card: string; before: Row; day: number; clean: boolean; aloud: boolean; finished: boolean }

export function openStore(file: string, now: () => number = Date.now) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);

  const all = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).all(...args) as Row[];
  const one = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).get(...args) as Row | undefined;
  const run = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).run(...args);
  const together = <T>(work: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    const version = Number(one('PRAGMA user_version')?.user_version ?? 0);
    if (version > MIGRATIONS.length) throw new Error('The data was written by a newer KiboWeb. Update this copy first.');
    const add = (missing: Missing) => Object.entries(missing).flatMap(([table, columns]) => {
      const there = new Set(all(`PRAGMA table_info(${table})`).map((c) => c.name));
      return Object.entries(columns).filter(([name]) => !there.has(name)).map(([name, type]) => `ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    }).join('; ');
    MIGRATIONS.slice(version).forEach((step, i) => together(() => db.exec(`${typeof step === 'string' ? step : add(step)}; PRAGMA user_version = ${version + i + 1};`)));
  } catch (error) {
    // Windows deletes no file that is still open.
    db.close();
    throw error;
  }
  // Left over from a stop in the middle of making.
  run("UPDATE cards SET status = 'queued' WHERE status = 'making'");

  /** What is stored, in the language that explains now. */
  const shown = (data: CardData): CardData => explainedCard(data, nativeIn(data.learning));
  const toCard = (r: Row): CardRow => { const card = readRow(r); return { ...card, data: card.data && shown(card.data) }; };
  const toEasy = (r: Row): EasyCard => ({ id: String(r.id), data: shown(CardData.parse(JSON.parse(String(r.data)))), past: JSON.parse(String(r.past)) as Situation[], saved: String(r.data) });
  const kv = (key: string) => one('SELECT value FROM kv WHERE key = ?', key)?.value as string | undefined;
  const putKv = (key: string, value: string) => run('INSERT INTO kv VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);

  const settings = (): Settings => {
    const saved = JSON.parse(kv('settings') ?? '{}') as Partial<Settings>;
    const parsed = Settings.safeParse({ ...DEFAULTS, ...saved });
    return parsed.success ? withHome(parsed.data.learning, parsed.data) : DEFAULTS;
  };
  const get = (id: string): CardRow => {
    const row = one('SELECT * FROM cards WHERE id = ?', id);
    if (!row) throw new AppError('not_found', 'no such card');
    return toCard(row);
  };
  /** The pages show one language at a time: the one in Settings. */
  const learning = () => settings().learning;
  const count = (where: string, ...args: number[]) => Number(one(`SELECT count(*) AS n FROM cards WHERE status = 'active' AND paused = 0 AND learning = ? AND ${where}`, learning(), ...args)?.n);
  const waitingBy = (end: number): Cards => ({ new: count('reps = 0 AND due <= ?', end), reviews: count('reps > 0 AND due <= ?', end) });
  /** What was added to today's limits, for the language on the pages. Tomorrow it is forgotten. */
  const moreToday = (): Cards => {
    const saved = JSON.parse(kv(`more:${learning()}`) ?? 'null') as (Cards & { day: number }) | null;
    return saved?.day === dayNumber(now()) ? { new: saved.new, reviews: saved.reviews } : { new: 0, reviews: 0 };
  };
  /** The cards reviewed today. One is new on the day of its first review. */
  const doneToday = (): Cards => {
    const start = endOfDay(endOfDay(now()) - DAY * 1.5);
    const row = one('SELECT count(*) AS n, coalesce(sum(first > ?), 0) AS fresh FROM (SELECT min(at) AS first, max(at) AS last FROM reviews JOIN cards ON cards.id = card_id WHERE learning = ? GROUP BY card_id) WHERE last > ?', start, learning(), start);
    return { new: Number(row?.fresh), reviews: Number(row?.n) - Number(row?.fresh) };
  };
  const limits = (): Cards => { const { newPerDay, reviewsPerDay } = settings(); return { new: newPerDay, reviews: reviewsPerDay }; };
  const share = () => shareOf({ limit: limits(), more: moreToday(), done: doneToday(), waiting: waitingBy(endOfDay(now())) });
  /** What is left to review today, within the limits. */
  const dueCount = () => { const { today } = share(); return today.new + today.reviews; };
  /** How many of the first `most` reviews of today were forgotten the last time: what Anki calls Learn. */
  const relearning = (most: number) => Number(one(`SELECT count(*) AS n FROM (SELECT id AS card FROM cards WHERE status = 'active' AND paused = 0 AND learning = ? AND reps > 0 AND due <= ? ORDER BY due, created_at LIMIT ?)
    WHERE (SELECT rating FROM reviews WHERE card_id = card ORDER BY id DESC LIMIT 1) = 'again'`, learning(), endOfDay(now()), most)?.n);
  /** Finds a word in the learner's own list, in any form: "suppliers" is "supplier". */
  const find = (word: string): CardRow | null => {
    const key = normaliseInput(word);
    const lang = learning();
    // Only English forms are known well enough to say that two words are one.
    const row = all("SELECT * FROM cards WHERE term IS NOT NULL AND learning = ? ORDER BY status <> 'active'", lang)
      .find((r) => normaliseInput(String(r.term)) === key || (lang === 'en' && isFormOf(key, String(r.term), lang)));
    return row ? toCard(row) : null;
  };
  const spentDays = () => {
    const sum = (rows: Row[]) => new Map(rows.map((r) => [Number(r.day), Number(r.s) / 60]));
    const minutes = sum(all('SELECT day, sum(seconds) AS s FROM activity GROUP BY day'));
    /** Of the language being learned now; any language keeps the streak. */
    const mine = sum(all('SELECT day, sum(seconds) AS s FROM activity WHERE learning = ? GROUP BY day', learning()));
    /** Without what was logged a day late. */
    const onTime = sum(all('SELECT day, sum(seconds) AS s FROM activity WHERE late = 0 GROUP BY day'));
    return { minutes, mine, onTime };
  };

  const lastRating = (id: string) => one('SELECT rating FROM reviews WHERE card_id = ? ORDER BY id DESC LIMIT 1', id)?.rating;
  const toItem = (r: Row): QueueItem[] => {
    const { id, data, reps } = toCard(r);
    return data ? [{ id, data, situation: reps % 3, hidden: reps > 0, fresh: Number(r.fresh_from) > 0 && reps - Number(r.fresh_from) < 3, kind: reps === 0 ? 'new' : lastRating(id) === 'again' ? 'learn' : 'due', next: ratingPreview(readCard(String(r.fsrs)), now()) }] : [];
  };

  /** Puts a finished card straight into the reviews. A card for the same term is kept. */
  const addCard = (data: CardData, due = now()): string => {
    const old = one('SELECT id FROM cards WHERE learning = ? AND term = ? COLLATE NOCASE', data.learning, data.term);
    if (old) return String(old.id);
    const id = crypto.randomUUID();
    run("INSERT INTO cards (id, input, learning, status, term, data, fsrs, due, created_at) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)",
      id, data.term, data.learning, data.term, JSON.stringify(data), JSON.stringify(newCard(due)), due, now());
    return id;
  };

  const knownCount = () => Number(one("SELECT count(*) AS n FROM cards WHERE status = 'active' AND reps > 0 AND term NOT LIKE '%[%' AND json_extract(fsrs, '$.scheduled_days') >= ?", KNOWN_AFTER)?.n ?? 0);
  const game = gameStore({ all, one, run, now, kv, putKv, due: dueCount, held: () => share().held.new, known: knownCount, minutes: () => spentDays().minutes, onTime: () => spentDays().onTime, dailyMinutes: () => settings().dailyMinutes, setDailyMinutes: (dailyMinutes) => void putKv('settings', JSON.stringify({ ...settings(), dailyMinutes })) });

  const episodes = episodeStore({ all, one, run, together, now, kv, putKv });

  const nativeIn = (language: Learning): Native => ownIn({ kv, settings }, language).native;
  const setup = (): SetupStep => SETUP_STEPS.find((step) => step === kv('setup')) ?? 'intro';
  const saveSettings = (patch: Partial<Settings>): Settings => {
    const before = settings();
    const moved = patch.learning !== undefined && patch.learning !== before.learning;
    const wanted = Settings.parse({ ...before, ...(moved && patch.learning ? ownIn({ kv, settings }, patch.learning) : null), ...patch });
    const next = withHome(wanted.learning, wanted);
    // A new goal after a reached one starts from zero.
    const total = [...spentDays().mine.values()].reduce((a, b) => a + b, 0);
    const reached = total - before.minutesBefore >= before.goalHours * 60;
    if (!moved && reached && patch.minutesBefore === undefined && (next.level !== before.level || next.goal !== before.goal)) next.minutesBefore = total;
    // A language that was only looked at during the setup is not one to come back to.
    if (moved && (setup() === 'done' || one('SELECT 1 FROM cards WHERE learning = ?', before.learning))) putKv(`goal:${before.learning}`, JSON.stringify(ownOf(before)));
    if (moved) run('DELETE FROM kv WHERE key = ?', `goal:${next.learning}`);
    putKv('settings', JSON.stringify(next));
    return next;
  };

  return {
    game,
    profiles: profileStore({ all, one, run, together, now, settings, saveSettings, kv, putKv, keepDays: () => { for (const day of game.studiedDays()) run('INSERT OR IGNORE INTO done_days VALUES (?)', day); } }),
    structures: structureStore({ all, one, run, together, now, learning, addCard, shown }),
    episodes,
    notes: noteStore({ kv, putKv, learning }),
    songs: songStore({ all, one, run, now, learning }),
    talks: talkStore({ all, one, run, together, now, learning }),
    stories: storyStore({ all, one, run, together, now, learning, kv, putKv, shown }),
    close: () => db.close(),
    /** Writes all of it to another file, without the keys. */
    copyTo(target: string) {
      run('VACUUM INTO ?', target);
      const copy = new DatabaseSync(target);
      try { copy.exec("DELETE FROM kv WHERE key LIKE 'key:%'; VACUUM;"); } finally { copy.close(); }
    },
    /** Puts what is in a copy in the place of everything here. The keys of this computer stay. The copy has to be of this version. */
    replaceWith(source: string) {
      run('ATTACH ? AS copy', source);
      // Emptying a table must not empty the ones that refer to it.
      db.exec('PRAGMA foreign_keys = OFF');
      try {
        together(() => {
          const tables = all("SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((r) => String(r.name));
          for (const t of tables) run(`DELETE FROM main.${t} ${t === 'kv' ? "WHERE key NOT LIKE 'key:%'" : ''}`);
          for (const t of tables) {
            const columns = all(`PRAGMA main.table_info(${t})`).map((r) => `"${String(r.name)}"`).join();
            run(`INSERT INTO main.${t} (${columns}) SELECT ${columns} FROM copy.${t} ${t === 'kv' ? "WHERE key NOT LIKE 'key:%'" : ''}`);
          }
        });
      } finally {
        db.exec('PRAGMA foreign_keys = ON; DETACH copy');
      }
      episodes.changed();
    },
    settings,
    saveSettings,
    /** The level of a language, also when another one is being learned now. */
    levelIn: (language: Learning): Settings['level'] => ownIn({ kv, settings }, language).level,
    /** The language that explains it. */
    nativeIn,
    savedKey: (name: KeyName) => kv(`key:${name}`),
    saveKey(name: KeyName, value: string) {
      if (value) putKv(`key:${name}`, value);
      else run('DELETE FROM kv WHERE key = ?', `key:${name}`);
    },

    setup,
    setSetup: (step: SetupStep) => void putKv('setup', step),

    get,
    find,
    /** Adds words to be made. Words already saved or waiting are left out. */
    enqueue(items: { text: string; context?: string | undefined; /** The episode of the library it was met in. */ episode?: string | undefined }[]): number {
      return together(() => {
        const lang = learning();
        const waiting = new Set(all('SELECT input, term FROM cards WHERE learning = ?', lang).flatMap((r) => [normaliseInput(String(r.input)), normaliseInput(String(r.term ?? ''))]));
        let added = 0;
        for (const { text, context, episode } of items) {
          const key = normaliseInput(text);
          if (!key || waiting.has(key)) continue;
          waiting.add(key);
          const id = crypto.randomUUID();
          if (episode) run('INSERT INTO episode_words VALUES (?, ?)', id, episode);
          run('INSERT INTO cards (id, input, context, learning, status, fsrs, due, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            id, text, context || null, lang, 'queued', JSON.stringify(newCard(now())), now(), now() + added);
          added++;
        }
        return added;
      });
    },
    /** The words that were added from an episode, without those that could not be made. */
    takenFrom: (episode: string): TakenWord[] => all("SELECT cards.* FROM episode_words JOIN cards ON id = card_id WHERE episode_id = ? AND status <> 'failed' ORDER BY created_at", episode).map(toCard).map(({ id, input, data, status, strength, learning: lang }) => ({
      id, term: data?.term ?? input, meaning: data?.short.native ?? null, native: data?.native ?? nativeIn(lang), status: status === 'active' || status === 'draft' ? status : 'making', strength, facts: data?.facts ?? null,
    })),
    /** Everything between "typed" and "learning", oldest first. */
    batch: () => all("SELECT * FROM cards WHERE status <> 'active' AND learning = ? ORDER BY created_at", learning()).map(toCard),
    /** Words that were added and not reviewed yet, from the moment they are asked for. Structures have no word to find in a text. */
    fresh: (): string[] => all("SELECT coalesce(term, input) AS term FROM cards WHERE learning = ? AND ((status = 'active' AND reps = 0) OR status NOT IN ('active', 'failed')) ORDER BY created_at", learning()).map((r) => String(r.term)).filter((term) => !isFrame(term)),
    takeQueued(): CardRow | null {
      const row = one("UPDATE cards SET status = 'making', error = NULL, detail = NULL WHERE id = (SELECT id FROM cards WHERE status = 'queued' ORDER BY created_at LIMIT 1) RETURNING *");
      return row ? toCard(row) : null;
    },
    /** Takes away the words that nobody works on yet. */
    dropQueued: () => void run("DELETE FROM cards WHERE status = 'queued' AND learning = ?", learning()),
    requeue: (id: string) => void run("UPDATE cards SET status = 'queued' WHERE id = ? AND status = 'making'", id),
    // A card removed while it was being made is simply not there any more.
    setMade: (id: string, data: CardData) => void run("UPDATE cards SET status = 'draft', term = ?, data = ? WHERE id = ?", data.term, JSON.stringify(data), id),
    setFailed: (id: string, error: CardError, detail: string | null) => void run("UPDATE cards SET status = 'failed', error = ?, detail = ? WHERE id = ?", error, detail, id),
    /** Makes a card again, for another spelling when `text` is given; `sure` when the word is not to be doubted. Leaves out a word that is already saved. */
    retry(id: string, text?: string, sure = false) {
      const card = get(id);
      if (card.status !== 'failed') return;
      if (text && find(normaliseInput(text))) throw new AppError('bad_request', `You already have “${text}”.`);
      run("UPDATE cards SET status = 'queued', input = ?, sure = ?, error = NULL, detail = NULL WHERE id = ?", text ?? card.input, Number(sure), id);
    },
    /** Makes a card that waits to be checked again, for the word people say instead. The old example with that word in it tells the meaning. */
    swap(id: string) {
      const { status, data } = get(id);
      const instead = data?.worth?.instead;
      if (status !== 'draft' || !instead) return;
      if (find(normaliseInput(instead))) throw new AppError('bad_request', `You already have “${instead}”.`);
      run("UPDATE cards SET status = 'queued', input = ?, context = ?, term = NULL, data = NULL, sure = 1 WHERE id = ?", instead, data.example.replace(/\*[^*]*\*/, instead), id);
    },
    noteCardTime: (seconds: number) => void putKv('cardTime', String(Math.round((Number(kv('cardTime') ?? seconds) * 2 + seconds) / 3))),
    cardTime: (): number | null => Number(kv('cardTime')) || null,
    /** Moves checked cards into the reviews. */
    accept: (ids: string[]): number =>
      together(() => ids.reduce((n, id) => n + Number(run("UPDATE cards SET status = 'active', due = ? WHERE id = ? AND status = 'draft'", now(), id).changes), 0)),
    setData(id: string, data: CardData): CardRow {
      if (!run('UPDATE cards SET data = ?, term = ? WHERE id = ? AND data IS NOT NULL', JSON.stringify(data), data.term, id).changes) throw new AppError('not_found', 'no such card');
      return get(id);
    },
    /** Finished cards of the language being learned that have no picture, or only a drawing. Structures get theirs with their lesson. */
    withoutPhoto: (drawn = false): string[] => all(`SELECT id FROM cards WHERE data IS NOT NULL AND learning = ? AND ${drawn ? IS_DRAWN : NO_PICTURE} AND term NOT LIKE '%[%' ORDER BY created_at`, learning()).map((r) => String(r.id)),
    /** False when the card got a photo in the meantime, or is gone. */
    addPhoto(id: string, { image, queries }: Pick<CardData, 'image' | 'queries'>): boolean {
      return Number(run(`UPDATE cards SET data = json_set(data, '$.image', json(?), '$.queries', json(?)) WHERE id = ? AND (${NO_PICTURE} OR ${IS_DRAWN})`, JSON.stringify(image), JSON.stringify(queries), id).changes) > 0;
    },
    /** Finished words, also of other languages, without facts. Structures have none. */
    withoutFacts(limit: number): CardRow[] {
      const [first] = all(`SELECT learning FROM cards WHERE ${NO_FACTS} LIMIT 1`);
      return first ? all(`SELECT * FROM cards WHERE ${NO_FACTS} AND learning = ? ORDER BY created_at LIMIT ?`, String(first.learning), limit).map(toCard) : [];
    },
    setFacts(id: string, facts: WordFacts): void {
      run("UPDATE cards SET data = json_set(data, '$.facts', json(?)) WHERE id = ? AND data IS NOT NULL", JSON.stringify(facts), id);
    },
    /** Cards with a drawing whose situations do not say yet what to draw. */
    withoutScenes: (limit: number): CardRow[] => all(`SELECT * FROM cards WHERE data IS NOT NULL AND ${IS_DRAWN} AND EXISTS (SELECT 1 FROM json_each(data, '$.situations') WHERE json_extract(value, '$.emoji') IS NULL) ORDER BY due LIMIT ?`, limit).map(toCard),
    /** `emoji` belongs to `situations`: one that was changed or replaced in the meantime is left alone. */
    setScenes(id: string, situations: Situation[], emoji: string[][]): void {
      const row = one('SELECT data FROM cards WHERE id = ? AND data IS NOT NULL', id);
      if (!row) return;
      const data = JSON.parse(String(row.data)) as CardData;
      data.situations = data.situations.map((s, i) => (s.ask.target === situations[i]?.ask.target && emoji[i] ? { ...s, emoji: emoji[i] } : s));
      run('UPDATE cards SET data = ? WHERE id = ?', JSON.stringify(data), id);
    },
    /** Cards whose situations were replaced and do not all have their own picture yet, the next ones to come back first. */
    withoutMomentPictures: (): EasyCard[] => all("SELECT id, data, past FROM cards WHERE data IS NOT NULL AND past <> '[]' AND EXISTS (SELECT 1 FROM json_each(data, '$.situations') WHERE json_extract(value, '$.image') IS NULL) ORDER BY due").map(toEasy).filter(({ data: { image } }) => !(image && isOwn(image))),
    /** Nothing happens when the situation was changed or replaced in the meantime. */
    setMomentPicture(id: string, situation: Situation, picture: { image: CardImage; emoji: string[] }): void {
      const row = one('SELECT data FROM cards WHERE id = ? AND data IS NOT NULL', id);
      if (!row) return;
      const data = JSON.parse(String(row.data)) as CardData;
      data.situations = data.situations.map((s) => (s.ask.target === situation.ask.target ? { ...s, ...picture } : s));
      run('UPDATE cards SET data = ? WHERE id = ?', JSON.stringify(data), id);
    },
    remove(id: string) {
      if (!run('DELETE FROM cards WHERE id = ?', id).changes) throw new AppError('not_found', 'no such card');
    },
    /** Puts back a card removed a moment ago. */
    restore(id: string, data: CardData) {
      run("INSERT OR IGNORE INTO cards (id, input, learning, status, term, data, fsrs, due, created_at) VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?)",
        id, data.term, data.learning, data.term, JSON.stringify(data), JSON.stringify(newCard(now())), now(), now());
    },
    isKnown: (term: string, except: string): boolean => Boolean(one('SELECT 1 FROM cards WHERE term = ? COLLATE NOCASE AND id <> ? AND learning = coalesce((SELECT learning FROM cards WHERE id = ?), ?)', term, except, except, learning())),
    /** The card in My words that has this word already. */
    idOf(term: string, except: string): string | null {
      const row = one("SELECT id FROM cards WHERE status = 'active' AND term = ? COLLATE NOCASE AND id <> ? AND learning = (SELECT learning FROM cards WHERE id = ?)", term, except, except);
      return row ? String(row.id) : null;
    },
    /** Due words first in the order they come up, then the rest by date. */
    words: (): CardRow[] => all("SELECT * FROM cards WHERE status = 'active' AND learning = ? ORDER BY paused, due > ?, reps = 0, due, created_at", learning(), endOfDay(now())).map(toCard),
    lastReviewed(): CardRow | null {
      const row = one("SELECT cards.* FROM reviews JOIN cards ON cards.id = card_id WHERE learning = ? ORDER BY reviews.id DESC LIMIT 1", learning());
      return row ? toCard(row) : null;
    },
    getLookup: (native: Native, word: string, sentence: string) =>
      one('SELECT term, meaning, pos, cefr, topic, worth FROM lookups WHERE learning = ? AND native = ? AND word = ? AND sentence = ?', learning(), native, word, sentence) as { term: string; meaning: string; pos: string | null; cefr: string | null; topic: string | null; worth: string | null } | undefined,
    putLookup: (native: Native, word: string, sentence: string, term: string, meaning: string, about: { pos?: string | null; cefr?: string | null; topic?: string | null; /** With the expression around the word. */ worth?: (Worth & { phrase?: Phrase | null; structure?: Around | null }) | null } = {}) =>
      void run('INSERT OR REPLACE INTO lookups (learning, native, word, sentence, term, meaning, pos, cefr, topic, worth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', learning(), native, word, sentence, term, meaning, about.pos ?? null, about.cefr ?? null, about.topic ?? null, about.worth ? JSON.stringify(about.worth) : null),

    /** What today brings: overdue first, then due today, then new words, each within its limit. */
    queue(): QueueItem[] {
      const { today } = share();
      const some = (which: string, most: number) => all(`SELECT * FROM cards WHERE status = 'active' AND paused = 0 AND learning = ? AND ${which} AND due <= ? ORDER BY due, created_at LIMIT ?`, learning(), endOfDay(now()), most).flatMap(toItem);
      return [...some('reps > 0', today.reviews), ...some('reps = 0', today.new)];
    },
    /** Adds cards to today, on top of the limits. Tomorrow starts with the usual ones. */
    addToToday(cards: Cards): void {
      const before = moreToday();
      putKv(`more:${learning()}`, JSON.stringify({ day: dayNumber(now()), new: before.new + cards.new, reviews: before.reviews + cards.reviews }));
    },
    /** One word, to say it again for its own sake. */
    queueOf: (id: string): QueueItem[] => all("SELECT * FROM cards WHERE status = 'active' AND id = ?", id).flatMap(toItem),
    review(input: { cardId: string; rating: Rating; answer: string; result: CheckResult | null; aloud?: boolean | undefined }): { due: number; left: number } {
      return together(() => {
        const row = one("SELECT fsrs, due, reps, lapses FROM cards WHERE id = ? AND status = 'active'", input.cardId);
        if (!row) throw new AppError('not_found', 'no such card');
        const next: Card = schedule(readCard(String(row.fsrs)), input.rating, now());
        const due = next.due.getTime();
        run('UPDATE cards SET fsrs = ?, due = ?, reps = ?, lapses = ? WHERE id = ?', JSON.stringify(next), due, next.reps, next.lapses, input.cardId);
        const { lastInsertRowid } = run('INSERT INTO reviews (card_id, at, rating, verdict, answer, result) VALUES (?, ?, ?, ?, ?, ?)',
          input.cardId, now(), input.rating, input.result?.verdict ?? null, input.answer, input.result ? JSON.stringify(input.result) : null);
        game.count('reviews');
        const clean = input.result?.verdict === 'correct';
        if (clean) game.count('clean');
        if (input.aloud) game.count('aloud');
        const left = dueCount();
        const finished = left === 0 && Number(run('INSERT OR IGNORE INTO done_days VALUES (?)', dayNumber(now())).changes) > 0;
        putKv('lastGrade', JSON.stringify({ review: Number(lastInsertRowid), card: input.cardId, before: row, day: dayNumber(now()), clean, aloud: Boolean(input.aloud), finished } satisfies LastGrade));
        return { due, left };
      });
    },
    /** Takes back the last grade, once: the card is as it was before it. */
    undoReview(cardId: string): void {
      together(() => {
        const last = JSON.parse(kv('lastGrade') ?? 'null') as LastGrade | null;
        if (last?.card !== cardId) throw new AppError('bad_request', 'That grade can’t be taken back any more.');
        const { fsrs, due, reps, lapses } = last.before;
        run('UPDATE cards SET fsrs = ?, due = ?, reps = ?, lapses = ? WHERE id = ?', fsrs ?? null, due ?? null, reps ?? null, lapses ?? null, cardId);
        run('DELETE FROM reviews WHERE id = ?', last.review);
        game.uncount(last.day, ['reviews', ...(last.clean ? ['clean' as const] : []), ...(last.aloud ? ['aloud' as const] : [])]);
        if (last.finished) run('DELETE FROM done_days WHERE day = ?', last.day);
        run("DELETE FROM kv WHERE key = 'lastGrade'");
      });
    },
    /** What Progress says about how well words are remembered. */
    learned() {
      const cards = all("SELECT * FROM cards WHERE status = 'active' AND learning = ?", learning()).map(toCard).filter((c) => !isFrame(c.data?.term ?? ''));
      const of = (s: Strength) => cards.filter((c) => c.strength === s).length;
      const hardest = cards.filter((c) => c.lapses > 0 && c.data).sort((a, b) => b.lapses - a.lapses || b.reps - a.reps).slice(0, HARDEST);
      return { known: of('known'), learning: of('learning'), new: of('new'), hardest: hardest.map((c) => ({ id: c.id, term: c.data?.term ?? '', native: c.data?.short.native ?? '', lapses: c.lapses })) };
    },
    pause(id: string, paused: boolean) {
      if (!run("UPDATE cards SET paused = ? WHERE id = ? AND status = 'active'", Number(paused), id).changes) throw new AppError('not_found', 'no such card');
    },
    /** The last things said with a word, the newest first. */
    said: (id: string): Said[] => all("SELECT at, answer, verdict, result FROM reviews WHERE card_id = ? AND trim(answer) <> '' ORDER BY id DESC LIMIT 5", id).map((r) => {
      const result = r.verdict === 'fix' && r.result !== null ? (JSON.parse(String(r.result)) as CheckResult) : null;
      return { at: Number(r.at), answer: String(r.answer), better: result?.better ?? null };
    }),
    /** Cards that became easy and wait for new situations. One that is due keeps its own: it may be on the screen. */
    easyCards(): EasyCard[] {
      return all(`SELECT id, data, past FROM cards WHERE status = 'active' AND paused = 0 AND data IS NOT NULL AND due > ? AND reps - fresh_from >= ${EASY_AFTER} AND ${EASY_AFTER} = (
        SELECT count(*) FROM (SELECT rating, verdict FROM reviews WHERE card_id = cards.id ORDER BY id DESC LIMIT ${EASY_AFTER}) WHERE rating IN ('good', 'easy') AND verdict IS NOT 'fix'
      ) ORDER BY due`, endOfDay(now())).map(toEasy);
    },
    /**
     * Formal and casual words from before a card could ask for more than a moment to speak in. As above, a card that is due waits until it was reviewed.
     * The others get other kinds of questions when they become easy.
     */
    toneCards: (): EasyCard[] => all(`SELECT id, data, past FROM cards WHERE status = 'active' AND paused = 0 AND data IS NOT NULL AND due > ? AND term NOT LIKE '%[%'
      AND json_extract(data, '$.facts.register') IN ('formal', 'informal') AND EXISTS (SELECT 1 FROM json_each(data, '$.situations') WHERE json_extract(value, '$.kind') IS NULL) ORDER BY due`, endOfDay(now())).map(toEasy),
    /** Its schedule and reviews stay. False when the card was changed or removed in the meantime. */
    setSituations({ id, data, past, saved }: EasyCard, situations: Situation[]): boolean {
      return Number(run('UPDATE cards SET data = ?, past = ?, fresh_from = reps WHERE id = ? AND data = ?', JSON.stringify({ ...data, situations, ...(data.home ? { home: { ...data.home, situations: [] } } : {}) }), JSON.stringify([...past, ...data.situations].slice(-PAST_KEPT)), id, saved).changes) > 0;
    },
    lastReview(id: string): { at: number; rating: Rating } | null {
      const row = one('SELECT at, rating FROM reviews WHERE card_id = ? ORDER BY id DESC LIMIT 1', id);
      return row ? { at: Number(row.at), rating: row.rating as Rating } : null;
    },

    /** Time spent on the site. Two open tabs cannot count the same minute twice. */
    tick(seconds: number, kind: Counted = 'site'): void {
      const at = now();
      const last = Number(kv('lastTick') ?? 0);
      const counted = Math.floor(Math.min(seconds, TICK_MAX, last > at ? TICK_MAX : (at - last) / 1000));
      if (counted <= 0) return;
      const day = dayNumber(at);
      together(() => {
        putKv('lastTick', String(at));
        const row = one("SELECT id FROM activity WHERE day = ? AND kind = ? AND learning = ?", day, kind, learning());
        if (row) run('UPDATE activity SET seconds = seconds + ?, at = ? WHERE id = ?', counted, at, row.id ?? null);
        else run("INSERT INTO activity (day, at, kind, seconds, learning) VALUES (?, ?, ?, ?, ?)", day, at, kind, counted, learning());
        game.studied(counted, last);
      });
    },
    /** What was studied today, in any language and outside KiboWeb too, beside the plan for a day. */
    studyToday(): StudyToday {
      const today = dayNumber(now());
      const { dailyMinutes: plan, goalHours, minutesBefore } = settings();
      const sum = (where: string, value: string | number) => Number(one(`SELECT sum(seconds) AS s FROM activity WHERE ${where} = ?`, value)?.s ?? 0);
      return { day: today, seconds: sum('day', today), plan, total: Math.max(0, sum('learning', learning()) - minutesBefore * 60), goalHours };
    },
    log(kind: Activity, minutes: number, yesterday = false): number {
      return Number(run('INSERT INTO activity (day, at, kind, seconds, learning, late) VALUES (?, ?, ?, ?, ?, ?)', dayNumber(now()) - Number(yesterday), now(), kind, minutes * 60, learning(), Number(yesterday)).lastInsertRowid);
    },
    changeLog(id: number, minutes: number) {
      if (!run("UPDATE activity SET seconds = ? WHERE id = ? AND kind NOT IN ('site', 'library')", minutes * 60, id).changes) throw new AppError('not_found', 'no such entry');
    },
    unlog(id: number) {
      if (!run("DELETE FROM activity WHERE id = ? AND kind NOT IN ('site', 'library')", id).changes) throw new AppError('not_found', 'no such entry');
    },

    progress() {
      const s = settings();
      const today = dayNumber(now());
      const { minutes, mine } = spentDays();
      const { stateOf, ...streak } = game.streak();
      const total = [...mine.values()].reduce((a, b) => a + b, 0) - s.minutesBefore;
      const pace = paceOf(mine, today);
      const day = (d: number) => ({ day: d, state: stateOf(d), minutes: Math.round(minutes.get(d) ?? 0) });
      const saturday = weekStart(today);
      return {
        level: s.level, goal: s.goal, hours: total / 60, goalHours: s.goalHours, dailyMinutes: s.dailyMinutes,
        /** Minutes a week, and the day the goal is reached at that pace, as a day number. */
        pace, finishDay: finishDay(s.goalHours * 60 - total, pace, today),
        today: day(today), studied: streak.longest > 0 || [...minutes.values()].some((m) => m >= 0.5), streak,
        /** Five weeks, from Saturday, up to the end of this one. */
        days: Array.from({ length: 35 }, (_, i) => day(saturday - 28 + i)),
        weeks: Array.from({ length: 7 }, (_, i) => {
          const start = saturday - 42 + i * 7;
          return { start, minutes: Math.round([...mine].reduce((sum, [d, m]) => (d >= start && d < start + 7 ? sum + m : sum), 0)) };
        }),
        log: all('SELECT id, day, kind, seconds FROM activity WHERE seconds >= 30 AND learning = ? ORDER BY day DESC, id DESC LIMIT 10', learning()).map((r) => ({ id: Number(r.id), day: Number(r.day), kind: r.kind as Activity | Counted, minutes: Math.max(1, Math.round(Number(r.seconds) / 60)) })),
      };
    },
    counts() {
      const { today, held } = share();
      const due = today.new + today.reviews;
      const done = doneToday();
      // Tomorrow has what comes back then and what today leaves, within the limits again.
      const waiting = waitingBy(endOfDay(endOfDay(now()) + DAY / 2));
      const next = shareOf({ limit: limits(), more: { new: 0, reviews: 0 }, done: { new: 0, reviews: 0 }, waiting: { new: waiting.new - today.new, reviews: waiting.reviews - today.reviews } }).today;
      return {
        total: count('1'), due, fresh: today.new, /** Of the reviews, those forgotten the last time. */ relearn: relearning(today.reviews), /** Over the limits of today. */ held, done: done.new + done.reviews, tomorrow: next.new + next.reviews,
        minutes: Math.max(1, minutesFor(due)),
        ready: Number(one("SELECT count(*) AS n FROM cards WHERE status = 'draft'")?.n), making: Number(one("SELECT count(*) AS n FROM cards WHERE status IN ('queued', 'making')")?.n),
        failed: Number(one("SELECT count(*) AS n FROM cards WHERE status = 'failed'")?.n),
      };
    },

    addUsage({ provider, model, tool, input, output, cost }: Pick<UsageRow, 'provider' | 'model' | 'tool' | 'cost'> & { input: number | null; output: number | null }): void {
      run('INSERT INTO usage (at, day, provider, model, tool, input, output, cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', now(), dayNumber(now()), provider, model, tool, input, output, cost);
    },
    usage: (): Usage => ({
      since: dayNumber(Number(kv('usageSince'))), today: dayNumber(now()),
      rows: all(`SELECT day, provider, model, tool, count(*) AS calls, sum(input IS NULL OR output IS NULL) AS silent, coalesce(sum(input), 0) AS input, coalesce(sum(output), 0) AS output, sum(cost) AS cost
        FROM usage GROUP BY day, provider, model, tool ORDER BY day`).map((r) => ({ ...r }) as unknown as UsageRow),
    }),

    getPhotoSearch(q: string, since: number): Photo[] | null {
      const row = one('SELECT photos FROM photo_searches WHERE q = ? AND at >= ?', q, since);
      return row ? (JSON.parse(String(row.photos)) as Photo[]) : null;
    },
    putPhotoSearch(q: string, photos: Photo[], at: number): void {
      run('DELETE FROM photo_searches WHERE at < ?', at - DAY);
      run('INSERT INTO photo_searches VALUES (?, ?, ?) ON CONFLICT (q) DO UPDATE SET photos = excluded.photos, at = excluded.at', q, JSON.stringify(photos), at);
    },
  };
}
export type Store = ReturnType<typeof openStore>;
export type Progress = ReturnType<Store['progress']>;
export type Counts = ReturnType<Store['counts']>;
