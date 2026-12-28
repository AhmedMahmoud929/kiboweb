import { CardData, Chapter, Lesson, StoryTaste, type ChapterRow, type StoryRow, type StoryWord } from './contract';
import { AppError } from './core/errors';
import type { Told1 } from './core/story';
import { FIRST_TASTE, OPENS_AT, type Candidate } from './core/taste';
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
  kv: (key: string) => string | undefined;
  putKv: (key: string, value: string) => unknown;
  /** A card in the language that explains now. */
  shown: (data: CardData) => CardData;
}

const toChapter = (r: Row): ChapterRow => ({
  id: String(r.id), storyId: String(r.story_id), number: Number(r.number), data: Chapter.parse(JSON.parse(String(r.data))),
  createdAt: Number(r.created_at), readAt: r.read_at === null ? null : Number(r.read_at), score: JSON.parse(String(r.score)) as ChapterRow['score'],
});

export type StoryCandidate = Candidate & Pick<StoryWord, 'cardId' | 'gloss' | 'native'>;

/** The stories, their chapters, and how the learner likes them. */
export function storyStore({ all, one, run, together, now, learning, kv, putKv, shown }: Tables) {
  const toStory = (r: Row): StoryRow => ({
    id: String(r.id), learning: r.learning as Learning, native: r.native as StoryRow['native'], level: r.level as StoryRow['level'],
    title: String(r.title), genre: r.genre as StoryRow['genre'], total: Number(r.total), cover: r.cover ? String(r.cover) : null,
    chapters: all('SELECT * FROM chapters WHERE story_id = ? ORDER BY number', String(r.id)).map(toChapter),
  });
  const chapter = (id: string): ChapterRow => {
    const row = one('SELECT * FROM chapters WHERE id = ?', id);
    if (!row) throw new AppError('not_found', 'This story is not there any more.');
    return toChapter(row);
  };
  /** Null until the learner has chosen. */
  const chosen = (): StoryTaste | null => {
    const parsed = StoryTaste.safeParse(JSON.parse(kv('storyTaste') ?? 'null'));
    return parsed.success ? parsed.data : null;
  };
  return {
    chosen,
    taste: (): StoryTaste => chosen() ?? FIRST_TASTE,
    saveTaste: (taste: StoryTaste) => void putKv('storyTaste', JSON.stringify(taste)),
    /** Opens once, with enough reviewed cards, and stays open when cards are removed later. */
    isOpen(): boolean {
      if (kv('storiesOpen')) return true;
      const cards = Number(one("SELECT count(*) AS n FROM cards WHERE status = 'active' AND reps > 0 AND learning = ?", learning())?.n);
      if (cards < OPENS_AT.cards) return false;
      const days = Number(one("SELECT count(DISTINCT date(at / 1000, 'unixepoch', 'localtime')) AS n FROM reviews")?.n);
      if (days < OPENS_AT.days) return false;
      putKv('storiesOpen', String(now()));
      return true;
    },
    isSeen: () => Boolean(kv('storiesSeen')),
    setSeen: () => void putKv('storiesSeen', '1'),

    chapter,
    get(id: string): StoryRow {
      const row = one('SELECT * FROM stories WHERE id = ?', id);
      if (!row) throw new AppError('not_found', 'This story is not there any more.');
      return toStory(row);
    },
    planOf: (id: string) => String(one('SELECT plan FROM stories WHERE id = ?', id)?.plan ?? ''),
    /** The newest story of any language that no cover was drawn for yet. */
    withoutCover(): StoryRow | null {
      const row = one('SELECT * FROM stories WHERE cover IS NULL ORDER BY created_at DESC LIMIT 1');
      return row ? toStory(row) : null;
    },
    /** `cover` is empty when it could not be drawn: it is not tried again. */
    setCover: (id: string, cover: string) => void run('UPDATE stories SET cover = ? WHERE id = ?', cover, id),
    /** Newest first. */
    list: (): StoryRow[] => all('SELECT * FROM stories WHERE learning = ? ORDER BY created_at DESC', learning()).map(toStory),
    start(story: Pick<StoryRow, 'learning' | 'native' | 'level' | 'genre' | 'total'>, { title, plan, chapter: first }: Told1) {
      together(() => {
        const id = crypto.randomUUID();
        run('INSERT INTO stories (id, learning, native, level, title, genre, total, plan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, story.learning, story.native, story.level, title, story.genre, story.total, plan, now());
        run('INSERT INTO chapters (id, story_id, number, data, created_at) VALUES (?, ?, 1, ?, ?)', crypto.randomUUID(), id, JSON.stringify(first), now());
      });
    },
    /** Does nothing when the story was dropped, or the chapter written, in the meantime. */
    addChapter(id: string, number: number, data: Chapter) {
      run('INSERT OR IGNORE INTO chapters (id, story_id, number, data, created_at) SELECT ?, id, ?, ?, ? FROM stories WHERE id = ? AND total >= ?', crypto.randomUUID(), number, JSON.stringify(data), now(), id, number);
    },
    setRead: (id: string) => void run('UPDATE chapters SET read_at = coalesce(read_at, ?) WHERE id = ?', now(), id),
    setScore: (id: string, score: { right: number; of: number }) => void run('UPDATE chapters SET score = ? WHERE id = ?', JSON.stringify(score), id),
    /** Leaves a story: what was read of it stays on the shelf. */
    drop(id: string) {
      together(() => {
        run('DELETE FROM chapters WHERE story_id = ? AND read_at IS NULL', id);
        const read = Number(one('SELECT count(*) AS n FROM chapters WHERE story_id = ?', id)?.n);
        if (read) run('UPDATE stories SET total = ? WHERE id = ?', read, id);
        else run('DELETE FROM stories WHERE id = ?', id);
      });
    },

    /** Everything a story can be written with: the cards, and structures practised but not in the cards. */
    candidates(): StoryCandidate[] {
      const cards = all(`SELECT id, data, due, reps, (SELECT max(at) FROM reviews WHERE card_id = cards.id AND (rating IN ('again', 'hard') OR verdict = 'fix')) AS missed
        FROM cards WHERE status = 'active' AND data IS NOT NULL AND learning = ?`, learning()).map((r): StoryCandidate => {
        const { term, gloss, short } = shown(CardData.parse(JSON.parse(String(r.data))));
        return { id: String(r.id), cardId: String(r.id), term, gloss, native: short.native, due: Number(r.due), reps: Number(r.reps), missed: r.missed as number | null };
      });
      const structures = all('SELECT id, lesson, right_count, created_at FROM structures WHERE learning = ? AND removed = 0 AND card_id IS NULL AND lesson IS NOT NULL AND right_count > 0', learning()).map((r): StoryCandidate => {
        const { term, gloss, short } = shown(Lesson.parse(JSON.parse(String(r.lesson))).card);
        return { id: String(r.id), cardId: null, term, gloss, native: short.native, due: now(), reps: Number(r.right_count), missed: null };
      });
      return [...cards, ...structures];
    },
  };
}
