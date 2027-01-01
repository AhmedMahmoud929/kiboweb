import { TalkReview, TalkScene, TalkTurn, type Slip, type SlipKind, type TalkCard, type TalkFix, type TalkIdea, type TalkIdeal, type TalkKind, type TalkRound, type TalkRow, type TalkScore } from './contract';
import { AppError } from './core/errors';
import { letters } from './core/term';
import type { Learning } from './languages';

type Value = string | number | null;
type Row = Record<string, Value>;
interface Tables {
  all: (sql: string, ...args: Value[]) => Row[];
  one: (sql: string, ...args: Value[]) => Row | undefined;
  run: (sql: string, ...args: Value[]) => { changes: number | bigint };
  together: <T>(work: () => T) => T;
  now: () => number;
  learning: () => Learning;
}

const DAY = 86_400_000;
/** After each right answer, the days until a mistake is asked again. After the last it is gone. */
const WAITS = [1, 4];
/** A habit is a kind of mistake made at least this often in the last weeks. */
const HABIT = { times: 2, days: 28, shown: 3 };

const parse = <T>(text: Value | undefined) => JSON.parse(String(text)) as T;
const toRound = (r: Row): TalkRound => ({
  id: String(r.id), number: Number(r.number), turns: TalkTurn.array().parse(parse(r.turns)), reached: parse<number[]>(r.reached), over: r.over === 1, ideas: parse<TalkIdea[]>(r.ideas),
  seconds: Number(r.seconds), review: r.review === null ? null : TalkReview.parse(parse(r.review)), doneAt: r.done_at === null ? null : Number(r.done_at),
});
const toSlip = (r: Row): Slip => ({
  id: String(r.id), learning: r.learning as Learning, native: r.native as Slip['native'], kind: r.kind as SlipKind, said: String(r.said), better: String(r.better),
  from: String(r.wrong), to: String(r.repaired), why: String(r.why), right: Number(r.right_count),
});

/** Scenes to talk and write in, what was said in them, and the mistakes worth another try. */
export function talkStore({ all, one, run, together, now, learning }: Tables) {
  // `rowid` keeps the order of what was written in the same moment.
  const roundsOf = (id: string) => all('SELECT * FROM talk_rounds WHERE talk_id = ? ORDER BY number', id).map(toRound);
  const toTalk = (r: Row): TalkRow => ({
    id: String(r.id), learning: r.learning as Learning, native: r.native as TalkRow['native'], level: r.level as TalkRow['level'], kind: r.kind as TalkKind,
    own: r.own === 1, scene: TalkScene.parse(parse(r.scene)), createdAt: Number(r.created_at), rounds: roundsOf(String(r.id)),
  });
  const get = (id: string): TalkRow => {
    const row = one('SELECT * FROM talks WHERE id = ?', id);
    if (!row) throw new AppError('not_found', 'This scene is not there any more.');
    return toTalk(row);
  };
  const toCard = ({ id, kind, own, level, scene, rounds }: TalkRow): TalkCard => ({
    id, kind, own, level, title: scene.title, place: scene.place, partner: scene.partner, manner: scene.manner, goals: scene.goals, image: scene.image?.url ?? null,
    times: rounds.filter((r) => r.doneAt !== null).length, open: rounds.some((r) => r.doneAt === null && r.turns.some((t) => t.by === 'me')),
    scores: rounds.flatMap((r) => r.review?.score?.total ?? []), doneAt: rounds.findLast((r) => r.doneAt !== null)?.doneAt ?? null,
  });
  /** Never finished once. The blank page has its own button. */
  const READY = "json_extract(scene, '$.place') <> '' AND NOT EXISTS (SELECT 1 FROM talk_rounds WHERE talk_id = talks.id AND done_at IS NOT NULL)";
  const DONE = 'EXISTS (SELECT 1 FROM talk_rounds WHERE talk_id = talks.id AND done_at IS NOT NULL)';
  const DUE = 'learning = ? AND next_at IS NOT NULL AND next_at <= ?';
  return {
    get,
    add(talk: Pick<TalkRow, 'learning' | 'native' | 'level' | 'kind' | 'own'>, scenes: TalkScene[]): string[] {
      return together(() => scenes.map((scene) => {
        const id = crypto.randomUUID();
        run('INSERT INTO talks (id, learning, native, level, kind, own, scene, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, talk.learning, talk.native, talk.level, talk.kind, Number(talk.own), JSON.stringify(scene), now());
        return id;
      }));
    },
    /** The blank page that nothing was written on yet. */
    blank: (): string | null => { const row = one(`SELECT id FROM talks WHERE learning = ? AND json_extract(scene, '$.place') = '' AND NOT ${DONE}`, learning()); return row ? String(row.id) : null; },
    rename: (id: string, title: string) => void run("UPDATE talks SET scene = json_set(scene, '$.title', ?) WHERE id = ?", title, id),
    remove: (id: string) => void run('DELETE FROM talks WHERE id = ?', id),
    ready: (): TalkCard[] => all(`SELECT * FROM talks WHERE learning = ? AND ${READY} ORDER BY own DESC, created_at, rowid`, learning()).map(toTalk).map(toCard),
    done: (limit: number): TalkCard[] => all(`SELECT * FROM talks WHERE learning = ? AND ${DONE} ORDER BY (SELECT max(done_at) FROM talk_rounds WHERE talk_id = talks.id) DESC LIMIT ?`, learning(), limit).map(toTalk).map(toCard),
    /** The newest scenes, for not writing them again. */
    before: (kind: TalkKind, limit: number): { title: string; manner: string | undefined; words: string[]; at: number }[] => all('SELECT scene, created_at FROM talks WHERE learning = ? AND kind = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', learning(), kind, limit)
      .map((r) => { const scene = TalkScene.parse(parse(r.scene)); return { title: scene.title, manner: scene.manner, words: scene.words.map((w) => w.term), at: Number(r.created_at) }; }),
    /** Takes away what nobody has begun, to make room for other ideas. */
    clear: (kind: TalkKind) => void run('DELETE FROM talks WHERE learning = ? AND kind = ? AND own = 0 AND NOT EXISTS (SELECT 1 FROM talk_rounds WHERE talk_id = talks.id)', learning(), kind),
    withoutPhoto: (): TalkRow[] => all("SELECT * FROM talks WHERE json_extract(scene, '$.image') IS NULL AND json_array_length(scene, '$.queries') > 0 ORDER BY kind <> 'chat', created_at, rowid").map(toTalk),
    addPhoto: (id: string, image: TalkScene['image']) => void run("UPDATE talks SET scene = json_set(scene, '$.image', json(?)) WHERE id = ?", JSON.stringify(image), id),

    /** The round that is going on, or a new one. */
    begin(id: string): TalkRound {
      return together(() => {
        const { kind, scene, rounds } = get(id);
        const last = rounds.at(-1);
        if (last && last.doneAt === null) return last;
        const turns: TalkTurn[] = kind === 'chat' ? [{ by: 'them', text: scene.opener }] : [];
        run("INSERT INTO talk_rounds (id, talk_id, number, turns, ideas, created_at) VALUES (?, ?, ?, ?, ?, ?)", crypto.randomUUID(), id, rounds.length + 1, JSON.stringify(turns), JSON.stringify(scene.ideas), now());
        return roundsOf(id).at(-1) as TalkRound;
      });
    },
    saveRound(roundId: string, { turns, reached, over, ideas, seconds }: Pick<TalkRound, 'turns' | 'reached' | 'over' | 'ideas' | 'seconds'>) {
      run('UPDATE talk_rounds SET turns = ?, reached = ?, over = ?, ideas = ?, seconds = ? WHERE id = ? AND done_at IS NULL', JSON.stringify(turns), JSON.stringify(reached), Number(over), JSON.stringify(ideas), seconds, roundId);
    },
    /** Ends a round. Its mistakes wait to be said right from tomorrow on, each sentence once. */
    finish(talk: Pick<TalkRow, 'learning' | 'native'>, roundId: string, review: TalkReview | null) {
      together(() => {
        if (!run('UPDATE talk_rounds SET review = ?, done_at = ? WHERE id = ? AND done_at IS NULL', review && JSON.stringify(review), now(), roundId).changes) return;
        const had = new Set(all('SELECT better FROM slips WHERE learning = ? AND next_at IS NOT NULL', talk.learning).map((r) => letters(String(r.better))));
        for (const f of review?.fixes ?? []) {
          const sentence = letters(f.better);
          run('INSERT INTO slips (id, learning, native, kind, said, better, wrong, repaired, why, created_at, next_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            f.id, talk.learning, talk.native, f.kind, f.said, f.better, f.from, f.to, f.why, now(), had.has(sentence) ? null : now() + DAY / 2);
          had.add(sentence);
        }
      });
    },
    addIdeal: (roundId: string, ideal: TalkIdeal) => void run("UPDATE talk_rounds SET review = json_set(review, '$.ideal', json(?)) WHERE id = ? AND review IS NOT NULL", JSON.stringify(ideal), roundId),
    addScore: (roundId: string, score: TalkScore) => void run("UPDATE talk_rounds SET review = json_set(review, '$.score', json(?)) WHERE id = ? AND review IS NOT NULL", JSON.stringify(score), roundId),
    /** The last scores, the newest at the end. */
    scores: (limit: number): number[] => all("SELECT json_extract(r.review, '$.score.total') AS total FROM talk_rounds r JOIN talks t ON t.id = r.talk_id WHERE t.learning = ? AND total IS NOT NULL ORDER BY r.done_at DESC LIMIT ?", learning(), limit).map((r) => Number(r.total)).reverse(),
    /** It was heard wrong, or the AI was: takes a mistake out of the feedback, and out of what is asked again. */
    dropFix(id: string) {
      together(() => {
        run('DELETE FROM slips WHERE id = ?', id);
        const row = one("SELECT id, review FROM talk_rounds WHERE review LIKE '%' || ? || '%'", id);
        if (!row) return;
        const review = TalkReview.parse(parse(row.review));
        run('UPDATE talk_rounds SET review = ? WHERE id = ?', JSON.stringify({ ...review, fixes: review.fixes.filter((f: TalkFix) => f.id !== id) }), String(row.id));
      });
    },

    /** With more than one mistake in a sentence, all of it has to be said right, and every reason is given. */
    slips: (limit = 10): Slip[] => all(`SELECT * FROM slips WHERE ${DUE} ORDER BY next_at LIMIT ?`, learning(), now(), limit).map((r) => {
      const slip = toSlip(r);
      const whys = all('SELECT why FROM slips WHERE learning = ? AND better = ? AND said = ? AND created_at = ? ORDER BY rowid', slip.learning, slip.better, slip.said, Number(r.created_at)).map((o) => String(o.why));
      return whys.length > 1 ? { ...slip, from: slip.said, to: slip.better, why: whys.join(' ') } : slip;
    }),
    slipCount: () => Number(one(`SELECT count(*) AS n FROM slips WHERE ${DUE}`, learning(), now())?.n),
    /** Said right it waits longer each time; said wrong it comes back tomorrow, and starts again. */
    answered(id: string, right: boolean) {
      const row = one('SELECT right_count FROM slips WHERE id = ?', id);
      if (!row) return;
      const times = right ? Number(row.right_count) + 1 : 0;
      const wait = right ? WAITS[times - 1] : WAITS[0];
      run('UPDATE slips SET right_count = ?, next_at = ? WHERE id = ?', times, wait === undefined ? null : now() + wait * DAY - DAY / 4, id);
    },
    /** The mistakes made last, for scenes in which they can be got right. */
    recent: (limit: number): Slip[] => all('SELECT * FROM slips WHERE learning = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', learning(), limit).map(toSlip),
    /** The kinds of mistakes that come back, each with its newest example. */
    habits(): { kind: SlipKind; times: number; from: string; to: string }[] {
      // SQLite takes the other columns from the row with the greatest value.
      return all(`SELECT kind, count(*) AS n, wrong, repaired, max(rowid) FROM slips WHERE learning = ? AND kind <> 'other' AND created_at > ? GROUP BY kind HAVING n >= ${HABIT.times} ORDER BY n DESC LIMIT ${HABIT.shown}`, learning(), now() - HABIT.days * DAY)
        .map((r) => ({ kind: r.kind as SlipKind, times: Number(r.n), from: String(r.wrong), to: String(r.repaired) }));
    },
    finishedAt: (since: number): number[] => all('SELECT done_at FROM talk_rounds WHERE done_at > ?', since).map((r) => Number(r.done_at)),
  };
}
