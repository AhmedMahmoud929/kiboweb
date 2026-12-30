import { DatabaseSync } from 'node:sqlite';
import type { Profile, Settings } from './contract';
import { AppError } from './core/errors';
import { USUAL } from './core/limits';
import { notesKey } from './note-store';
import { anotherThan, LEARNING, LEARNING_INFO, type Learning } from './languages';

type Value = string | number | null;
type Row = Record<string, Value>;
interface Tables {
  all: (sql: string, ...args: Value[]) => Row[];
  one: (sql: string, ...args: Value[]) => Row | undefined;
  run: (sql: string, ...args: Value[]) => { changes: number | bigint };
  together: <T>(work: () => T) => T;
  now: () => number;
  settings: () => Settings;
  saveSettings: (patch: Partial<Settings>) => Settings;
  kv: (key: string) => string | undefined;
  putKv: (key: string, value: string) => unknown;
  /** Keeps the days that counted for the streak, also when their minutes go. */
  keepDays: () => void;
}

/** What each language keeps for itself. The one being learned now has it in the settings, the others under `goal:`. */
export type Own = Pick<Settings, 'native' | 'home' | 'level' | 'goal' | 'goalHours' | 'minutesBefore' | 'newPerDay' | 'reviewsPerDay'>;
export const ownOf = ({ native, home, level, goal, goalHours, minutesBefore, newPerDay, reviewsPerDay }: Own): Own => ({ native, home, level, goal, goalHours, minutesBefore, newPerDay, reviewsPerDay });
const FIRST: Omit<Own, 'native' | 'home'> = { level: 'A1', goal: 'A2', goalHours: 200, minutesBefore: 0, newPerDay: USUAL.new, reviewsPerDay: USUAL.reviews };
const keyOf = (learning: Learning) => `goal:${learning}`;

/** What belongs to one language. The rows that hang on these go with them: reviews, structures, chapters, rounds. */
const MAIN = ['cards', 'songs', 'texts', 'stories', 'talks', 'slips', 'lookups', 'activity'];
/** In the order they are put back, each with how its rows are found in a copy. */
const PARTS: [table: string, of: string][] = [
  ['cards', 'learning = ?'], ['reviews', 'card_id IN (SELECT id FROM copy.cards WHERE learning = ?)'], ['texts', 'learning = ?'], ['structures', 'learning = ?'], ['songs', 'learning = ?'],
  ['stories', 'learning = ?'], ['chapters', 'story_id IN (SELECT id FROM copy.stories WHERE learning = ?)'], ['talks', 'learning = ?'], ['talk_rounds', 'talk_id IN (SELECT id FROM copy.talks WHERE learning = ?)'],
  ['slips', 'learning = ?'], ['lookups', 'learning = ?'], ['activity', 'learning = ?'],
];

/** What is known of a language that is not being learned now. */
export function ownIn({ kv, settings }: Pick<Tables, 'kv' | 'settings'>, learning: Learning): Own {
  const now = settings();
  if (now.learning === learning) return ownOf(now);
  const saved = JSON.parse(kv(keyOf(learning)) ?? '{}') as Partial<Own>;
  // Kept without it before 26 December 2026, when one language explained everything.
  const native = saved.native ?? anotherThan(learning, now.native);
  return withHome(learning, { ...FIRST, ...saved, native, home: saved.home ?? now.home });
}

/** The learner's own language is the one that explains, unless the learned one explains itself. */
export const withHome = <T extends Pick<Own, 'native' | 'home'>>(learning: Learning, own: T): T => ({ ...own, home: own.native === learning ? anotherThan(learning, own.home) : own.native });

/** The languages someone learns. Each has its own words, texts, level and hours. The streak and the daily goals are shared. */
export function profileStore(tables: Tables) {
  const { all, one, run, together, settings, saveSettings, kv, putKv, keepDays } = tables;
  const has = (learning: Learning) => settings().learning === learning || kv(keyOf(learning)) !== undefined;
  const number = (sql: string, ...args: Value[]) => Number(one(sql, ...args)?.n ?? 0);
  const known = (learning: Learning) => { if (!has(learning)) throw new AppError('not_found', 'You don’t learn this language here.'); };

  const list = (): Profile[] => LEARNING.filter(has).map((learning) => ({
    learning, ...ownIn(tables, learning), now: settings().learning === learning,
    words: number("SELECT count(*) AS n FROM cards WHERE status = 'active' AND learning = ?", learning),
    texts: number('SELECT count(*) AS n FROM texts WHERE learning = ?', learning),
    stories: number('SELECT count(*) AS n FROM stories WHERE learning = ?', learning),
    talks: number('SELECT count(*) AS n FROM talks WHERE learning = ? AND EXISTS (SELECT 1 FROM talk_rounds WHERE talk_id = talks.id)', learning),
    minutes: Math.round(number('SELECT sum(seconds) AS n FROM activity WHERE learning = ?', learning) / 60),
  }));

  return {
    list,
    /** Begins a language and goes on with it. */
    create(learning: Learning, own: Pick<Own, 'native' | 'home' | 'level' | 'goal' | 'goalHours'>) {
      if (has(learning)) throw new AppError('bad_request', `You learn ${LEARNING_INFO[learning].name} already.`);
      return saveSettings({ learning, ...own, minutesBefore: 0, newPerDay: FIRST.newPerDay, reviewsPerDay: FIRST.reviewsPerDay });
    },
    edit(learning: Learning, own: Partial<Omit<Own, 'minutesBefore'>>) {
      known(learning);
      if (settings().learning === learning) return void saveSettings(own);
      const next = withHome(learning, { ...ownIn(tables, learning), ...own });
      putKv(keyOf(learning), JSON.stringify(next));
    },
    /** Takes a language away with all that belongs to it. The last one stays. */
    remove(learning: Learning) {
      known(learning);
      const other = LEARNING.find((l) => l !== learning && has(l));
      if (!other) throw new AppError('bad_request', 'This is your only language. Add another one first.');
      together(() => {
        keepDays();
        if (settings().learning === learning) saveSettings({ learning: other });
        for (const table of MAIN) run(`DELETE FROM ${table} WHERE learning = ?`, learning);
        for (const key of [keyOf(learning), notesKey(learning)]) run('DELETE FROM kv WHERE key = ?', key);
      });
    },
    /** Brings back a language that was just taken away, from a copy that was made before. */
    bringBack(learning: Learning, file: string) {
      if (has(learning)) throw new AppError('bad_request', `You learn ${LEARNING_INFO[learning].name} already.`);
      const copy = new DatabaseSync(file, { readOnly: true });
      const own = (() => {
        const read = (key: string) => copy.prepare('SELECT value FROM kv WHERE key = ?').get(key)?.value as string | undefined;
        try { return ownIn({ kv: read, settings: () => JSON.parse(read('settings') ?? '{}') as Settings }, learning); } finally { copy.close(); }
      })();
      run('ATTACH ? AS copy', file);
      try {
        together(() => {
          for (const [table, of] of PARTS) {
            // These are numbered here, and a number can be taken by now.
            const numbered = table === 'reviews' || table === 'activity';
            const columns = all(`PRAGMA main.table_info(${table})`).map((r) => String(r.name)).filter((c) => !(numbered && c === 'id')).map((c) => `"${c}"`).join();
            run(`INSERT INTO main.${table} (${columns}) SELECT ${columns} FROM copy.${table} WHERE ${of} ORDER BY rowid`, learning);
          }
          run('UPDATE main.episodes SET text_id = (SELECT text_id FROM copy.episodes AS e WHERE e.id = main.episodes.id) WHERE text_id IS NULL AND id IN (SELECT id FROM copy.episodes WHERE text_id IN (SELECT id FROM main.texts WHERE learning = ?))', learning);
          putKv(keyOf(learning), JSON.stringify(own));
        });
      } finally {
        run('DETACH copy');
      }
    },
  };
}
