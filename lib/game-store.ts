import { OWNED } from './contract';
import { BADGES, pickTasks, type BadgeId, TASKS, type Measure, type Task, type TaskKind } from './core/goals';
import { BIG_DAY, DAY_NEEDS, streakOf, type Streak } from './core/streak';
import { dayNumber, endOfDay } from './days';

type Value = string | number | null;
type Row = Record<string, Value>;
interface Tables {
  all: (sql: string, ...args: Value[]) => Row[];
  one: (sql: string, ...args: Value[]) => Row | undefined;
  run: (sql: string, ...args: Value[]) => { changes: number | bigint };
  now: () => number;
  /** Minutes studied on each day, in any language. */
  minutes: () => Map<number, number>;
  /** The same without what was logged a day late: only this keeps a streak. */
  onTime: () => Map<number, number>;
  dailyMinutes: () => number;
  setDailyMinutes: (minutes: number) => void;
  /** Reviews left for today. */
  due: () => number;
  /** New words that wait because of the daily limit. */
  held: () => number;
  /** Words that are remembered for weeks. */
  known: () => number;
  kv: (key: string) => string | undefined;
  putKv: (key: string, value: string) => unknown;
}

/** `target` is never more than what can be done today, `asked` is what was chosen. */
export interface TaskNow extends Task { now: number; asked: number }
export interface BadgeNow { id: BadgeId; now: number; /** The day it was earned. */ day: number | null }
export interface Goals {
  /** What today has so far, towards counting for the streak. */
  today: { done: boolean; reviews: number; minutes: number; /** Minutes that are enough. */ needs: number };
  tasks: TaskNow[];
  /** The goals someone chose for every day, or null when they are picked for them. */
  mine: Task[] | null;
  /** What can be chosen now. */
  offers: TaskKind[];
  /** The minutes planned for a day, which are also the goal for study time. */
  plan: number;
  /** Reviews waiting. */
  due: number;
  badges: BadgeNow[];
  /** What was reached and not celebrated yet. */
  news: { day: boolean; tasks: boolean; badges: BadgeId[] };
}

/** Counted for each day beside the minutes, in the table `days`. */
type Counter = 'reviews' | 'clean' | 'aloud' | 'sentences' | 'shadowed';

/** A longer pause ends a stretch of study without a stop. */
const PAUSE = 3 * 60_000;

/** The streak, the tasks of the day and the badges. */
export function gameStore({ all, one, run, now, minutes, onTime, dailyMinutes, setDailyMinutes, due, held, known, kv, putKv }: Tables) {
  const today = () => dayNumber(now());
  const number = (sql: string, ...args: Value[]) => Number(one(sql, ...args)?.n ?? 0);
  // Someone who planned less than that a day gets what they planned.
  const needs = () => Math.min(DAY_NEEDS.minutes, dailyMinutes());
  const openDay = () => void run('INSERT OR IGNORE INTO days (day) VALUES (?)', today());

  /** The days that count for the streak, with what was done on them. */
  const studied = () => {
    const spent = onTime();
    const reviews = new Map(all('SELECT day, reviews FROM days WHERE reviews > 0').map((r) => [Number(r.day), Number(r.reviews)]));
    const done = new Set(all('SELECT day FROM done_days').map((r) => Number(r.day)));
    for (const [day, m] of spent) if (m >= needs()) done.add(day);
    for (const [day, n] of reviews) if (n >= DAY_NEEDS.reviews) done.add(day);
    return { done, reviews, spent };
  };
  const streak = (): Streak => {
    const { done, reviews, spent } = studied();
    return streakOf(done, today(), (day) => (reviews.get(day) ?? 0) >= BIG_DAY.reviews || (spent.get(day) ?? 0) >= BIG_DAY.minutes);
  };

  /** Words added today: their cards are made, checked or not. */
  const addedToday = (): string[] => {
    const end = endOfDay(now());
    return all("SELECT json_extract(data, '$.pos') AS pos FROM cards WHERE data IS NOT NULL AND term NOT LIKE '%[%' AND created_at <= ? AND created_at > ?", end, endOfDay(end - 36 * 3_600_000)).map((r) => String(r.pos));
  };

  const watchedToday = () => all('SELECT watched_at FROM episodes WHERE watched_at IS NOT NULL').filter((r) => dayNumber(Number(r.watched_at)) === today()).length;
  const readToday = () => all('SELECT read_at FROM chapters WHERE read_at IS NOT NULL').filter((r) => dayNumber(Number(r.read_at)) === today()).length;

  const talkedToday = () => all('SELECT done_at FROM talk_rounds WHERE done_at > ?', now() - 48 * 3_600_000).filter((r) => dayNumber(Number(r.done_at)) === today()).length;

  /** The minutes of a chosen goal are the plan in Settings, so the two never differ. */
  const mine = (): Task[] | null => (JSON.parse(kv('goals') ?? 'null') as Task[] | null)?.map((t) => (t.kind === 'minutes' ? { ...t, target: dailyMinutes() } : t)) ?? null;

  const hasStructures = () => number("SELECT count(*) AS n FROM structures WHERE removed = 0 AND status = 'ready' AND right_count < ?", OWNED) > 0;
  const hasStory = () => number('SELECT count(*) AS n FROM chapters WHERE read_at IS NULL') > 0 || readToday() > 0;
  const offers = (chosen: Task[] | null): TaskKind[] => TASKS.filter((kind) => chosen?.some((t) => t.kind === kind)
    || (kind === 'sentences' ? hasStructures() : kind === 'story' ? number('SELECT count(*) AS n FROM chapters') > 0 : kind === 'episode' ? number('SELECT count(*) AS n FROM episodes') > 0 : true));

  const choose = (row: Row): Task[] => mine() ?? pickTasks({
    day: today(), work: due() + Number(row.reviews), full: held() > 0,
    speaks: number('SELECT sum(aloud) AS n FROM days') > 0,
    structures: hasStructures(),
    story: hasStory(),
    talks: number('SELECT count(*) AS n FROM talk_rounds WHERE done_at IS NOT NULL') > 0,
  });

  const measures = (s: Streak, spent: ReadonlyMap<number, number>): Record<Measure, number> => ({
    streak: s.longest,
    hours: [...spent.values()].reduce((a, b) => a + b, 0) / 60,
    words: number("SELECT count(*) AS n FROM cards WHERE status = 'active' AND term NOT LIKE '%[%'"),
    reviews: number('SELECT sum(reviews) AS n FROM days'),
    aloud: number('SELECT sum(aloud) AS n FROM days'),
    owned: number('SELECT count(*) AS n FROM structures WHERE right_count >= ?', OWNED),
    chapters: number('SELECT count(*) AS n FROM chapters WHERE read_at IS NOT NULL'),
    focus: Math.floor(number('SELECT max(focus) AS n FROM days') / 60),
    full: number('SELECT count(*) AS n FROM days WHERE full > 0'),
    episodes: number('SELECT count(*) AS n FROM episodes WHERE watched_at IS NOT NULL'),
    shadowed: number('SELECT sum(shadowed) AS n FROM days'),
    known: known(),
    clean: number('SELECT sum(clean) AS n FROM days'),
  });

  /** Where everything stands. What was reached is saved here, so a badge stays when a word is removed later. */
  const goals = (): Goals => {
    openDay();
    const day = today();
    const row = one('SELECT * FROM days WHERE day = ?', day) ?? {};
    const saved = row.tasks ? (JSON.parse(String(row.tasks)) as Task[]) : null;
    const tasks = saved ?? choose(row);
    if (!saved) run('UPDATE days SET tasks = ? WHERE day = ?', JSON.stringify(tasks), day);

    const chosen = mine();
    const spent = minutes();
    const waiting = due();
    const added = addedToday();
    const counted: Record<TaskKind, number> = {
      minutes: Math.floor(spent.get(day) ?? 0), episode: watchedToday(), talk: talkedToday(),
      reviews: Number(row.reviews), clean: Number(row.clean), aloud: Number(row.aloud), sentences: Number(row.sentences), focus: Math.floor(Number(row.focus) / 60),
      story: readToday(), words: added.length, verbs: added.filter((pos) => /\bverb/i.test(pos)).length,
    };
    // Nobody can review more than what is due, and that changes during the day.
    const can = (kind: TaskKind) => (kind === 'reviews' || kind === 'clean' || kind === 'aloud' ? Number(row.reviews) + waiting : Infinity);
    const progress = tasks.map((t): TaskNow => {
      const asked = t.kind === 'minutes' ? dailyMinutes() : t.target;
      const target = Math.min(asked, can(t.kind));
      return { kind: t.kind, asked, target, now: Math.min(target, counted[t.kind]) };
    });
    let full = Number(row.full);
    if (!full && progress.some((t) => t.target > 0) && progress.every((t) => t.now >= t.target)) {
      full = 1;
      run('UPDATE days SET full = 1 WHERE day = ?', day);
    }

    const s = streak();
    const value = measures(s, spent);
    for (const b of BADGES) if (value[b.of] >= b.need) run('INSERT OR IGNORE INTO badges (id, day) VALUES (?, ?)', b.id, day);
    const earned = new Map(all('SELECT id, day, seen FROM badges').map((r) => [String(r.id), r]));
    const done = s.stateOf(day) === 'studied';
    return {
      today: { done, reviews: counted.reviews, minutes: Math.floor(spent.get(day) ?? 0), needs: needs() },
      tasks: progress,
      mine: chosen, offers: offers(chosen), plan: dailyMinutes(), due: waiting,
      badges: BADGES.map(({ id, of }) => ({ id, now: value[of], day: earned.has(id) ? Number(earned.get(id)?.day) : null })),
      news: { day: done && !row.cheered, tasks: full === 1, badges: BADGES.filter(({ id }) => earned.get(id)?.seen === 0).map((b) => b.id) },
    };
  };

  return {
    streak,
    studiedDays: () => studied().done,
    goals,
    /** Chooses the goals of every day, from today on. With null they are picked again. */
    setMine(chosen: Task[] | null, plan?: number) {
      putKv('goals', JSON.stringify(chosen));
      const time = plan ?? chosen?.find((t) => t.kind === 'minutes')?.target;
      if (time) setDailyMinutes(time);
      openDay();
      run('UPDATE days SET tasks = NULL WHERE day = ?', today());
    },
    count(what: Counter) {
      openDay();
      run(`UPDATE days SET ${what} = ${what} + 1 WHERE day = ?`, today());
    },
    /** Takes back what was counted for one review. */
    uncount(day: number, what: Counter[]) {
      for (const w of what) run(`UPDATE days SET ${w} = max(0, ${w} - 1) WHERE day = ?`, day);
    },
    /** Follows how long someone studies without a stop. `last` is when time was counted before this. */
    studied(seconds: number, last: number) {
      const stretch = (now() - last <= PAUSE ? Number(kv('stretch') ?? 0) : 0) + seconds;
      putKv('stretch', String(stretch));
      openDay();
      run('UPDATE days SET focus = max(focus, ?) WHERE day = ?', stretch, today());
    },
    /** These were celebrated. */
    seen({ day, tasks, badges }: Goals['news']) {
      if (day) run('UPDATE days SET cheered = 1 WHERE day = ?', today());
      if (tasks) run('UPDATE days SET full = 2 WHERE day = ? AND full = 1', today());
      for (const id of badges) run('UPDATE badges SET seen = 1 WHERE id = ?', id);
    },
  };
}
