import { Lesson, Video, type CardData, type StructureRow, type TextRow } from './contract';
import { AppError } from './core/errors';
import { frameKey, markFrame } from './core/frame';
import type { FoundStructure, FoundText, Judgement } from './core/structures';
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
  /** `due` is when it first comes up: now, unless given. */
  addCard: (data: CardData, due?: number) => string;
  /** A card in the language that explains now. */
  shown: (data: CardData) => CardData;
}

const toText = (r: Row): TextRow => ({
  id: String(r.id), learning: r.learning as Learning, title: String(r.title), level: r.level as TextRow['level'], text: String(r.text),
  status: r.status as TextRow['status'], createdAt: Number(r.created_at), known: JSON.parse(String(r.known)) as string[],
  video: r.video === null ? null : Video.parse(JSON.parse(String(r.video))),
});
/** What the text is called that holds structures met one by one. */
const MET = 'Structures I met';
const DAY = 86_400_000;
const lineOf = (r: Row) => {
  const { line } = JSON.parse(String(r.found)) as FoundStructure;
  return markFrame(line, String(r.frame), r.learning as Learning) ?? line;
};
const readRow = (r: Row): StructureRow => ({
  id: String(r.id), textId: String(r.text_id), frame: String(r.frame), line: lineOf(r), status: r.status as StructureRow['status'],
  lesson: r.lesson === null ? null : Lesson.parse(JSON.parse(String(r.lesson))), right: Number(r.right_count), best: r.best as string | null, cardId: r.card_id as string | null,
});

/** Texts and the structures found in them. A removed structure stays, unseen, so that it is not found again. */
export function structureStore({ all, one, run, together, now, learning, addCard, shown }: Tables) {
  const toStructure = (r: Row): StructureRow => { const row = readRow(r); return { ...row, lesson: row.lesson && { ...row.lesson, card: shown(row.lesson.card) } }; };
  // Left over from a stop in the middle.
  run("UPDATE texts SET status = 'waiting' WHERE status = 'reading'");
  run("UPDATE structures SET status = 'waiting' WHERE status = 'writing'");
  const get = (id: string): StructureRow => {
    const row = one('SELECT * FROM structures WHERE id = ?', id);
    if (!row) throw new AppError('not_found', 'This structure is not there any more.');
    return toStructure(row);
  };
  const SHOWN = 'removed = 0 ORDER BY created_at DESC, position';
  return {
    get,
    addText(text: string, video?: Video): string {
      const id = crypto.randomUUID();
      const title = video?.title || text.replace(/\s+/g, ' ').slice(0, 60).trim();
      run("INSERT INTO texts (id, learning, title, text, status, created_at, video) VALUES (?, ?, ?, ?, 'waiting', ?, ?)", id, learning(), title, text, now(), video ? JSON.stringify(video) : null);
      return id;
    },
    /** One structure met in a conversation, a story or an episode. They gather in a text of their own, and its lesson is written like the others. */
    addMet({ frame, line, gloss }: FoundStructure, level: TextRow['level']): string {
      return together(() => {
        const language = learning();
        const same = all('SELECT id, frame, text_id, removed FROM structures WHERE learning = ?', language).find((r) => frameKey(String(r.frame)) === frameKey(frame));
        if (same) { run('UPDATE structures SET removed = 0 WHERE id = ?', String(same.id)); return String(same.text_id); }
        const row = one('SELECT id, text FROM texts WHERE learning = ? AND title = ? ORDER BY created_at DESC LIMIT 1', language, MET);
        const id = row ? String(row.id) : crypto.randomUUID();
        if (row) run('UPDATE texts SET text = ? WHERE id = ?', `${String(row.text)}\n${line}`, id);
        else run("INSERT INTO texts (id, learning, title, text, status, level, created_at) VALUES (?, ?, ?, ?, 'ready', ?, ?)", id, language, MET, line, level, now());
        run("INSERT INTO structures (id, text_id, learning, position, frame, found, status, created_at) SELECT ?, id, ?, (SELECT coalesce(max(position), 0) + 1 FROM structures WHERE text_id = texts.id), ?, ?, 'waiting', created_at FROM texts WHERE id = ?",
          crypto.randomUUID(), language, frame, JSON.stringify({ frame, line, gloss }), id);
        return id;
      });
    },
    text(id: string): TextRow {
      const row = one('SELECT * FROM texts WHERE id = ?', id);
      if (!row) throw new AppError('not_found', 'This text is not there any more.');
      return toText(row);
    },
    texts: (): TextRow[] => all('SELECT * FROM texts WHERE learning = ? ORDER BY created_at DESC', learning()).map(toText),
    removeText: (id: string) => void run('DELETE FROM texts WHERE id = ?', id),
    of: (textId: string): StructureRow[] => all(`SELECT * FROM structures WHERE text_id = ? AND ${SHOWN}`, textId).map(toStructure),
    all: (): StructureRow[] => all(`SELECT * FROM structures WHERE learning = ? AND ${SHOWN}`, learning()).map(toStructure),
    /** Every structure of a language, also removed ones and cards whose text is gone. */
    frames: (language: Learning): string[] => all("SELECT frame FROM structures WHERE learning = ? UNION SELECT term FROM cards WHERE learning = ? AND term LIKE '%[%'", language, language).map((r) => String(r.frame)),
    /** Reads a text, again when its structures are wanted anew. */
    reread: (id: string) => void run("UPDATE texts SET status = 'waiting' WHERE id = ? AND status IN ('ready', 'failed')", id),
    takeText(): TextRow | null {
      const row = one("UPDATE texts SET status = 'reading' WHERE id = (SELECT id FROM texts WHERE status = 'waiting' ORDER BY created_at LIMIT 1) RETURNING *");
      return row ? toText(row) : null;
    },
    setText: (id: string, status: TextRow['status']) => void run('UPDATE texts SET status = ? WHERE id = ?', status, id),
    setFound(id: string, { title, level, structures, known }: FoundText) {
      together(() => {
        const row = one('SELECT learning, known, video FROM texts WHERE id = ?', id);
        // Deleted while it was being read.
        if (!row) return;
        const named = row.video === null ? '' : Video.parse(JSON.parse(String(row.video))).title;
        const all_ = [...new Set([...(JSON.parse(String(row.known)) as string[]), ...known])];
        run("UPDATE texts SET status = 'ready', title = ?, level = ?, known = ? WHERE id = ?", named || title, level, JSON.stringify(all_), id);
        const from = Number(one('SELECT coalesce(max(position), 0) AS n FROM structures WHERE text_id = ?', id)?.n);
        structures.forEach((s, i) => run("INSERT INTO structures (id, text_id, learning, position, frame, found, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?)",
          crypto.randomUUID(), id, row.learning ?? null, from + i + 1, s.frame, JSON.stringify(s), Number(one('SELECT created_at AS n FROM texts WHERE id = ?', id)?.n)));
      });
    },
    take(): { id: string; learning: Learning; found: FoundStructure } | null {
      const row = one("UPDATE structures SET status = 'writing' WHERE id = (SELECT id FROM structures WHERE status = 'waiting' AND removed = 0 ORDER BY created_at, position LIMIT 1) RETURNING *");
      return row ? { id: String(row.id), learning: row.learning as Learning, found: JSON.parse(String(row.found)) as FoundStructure } : null;
    },
    setStatus: (id: string, status: StructureRow['status']) => void run('UPDATE structures SET status = ? WHERE id = ?', status, id),
    setLesson: (id: string, lesson: Lesson) => void run("UPDATE structures SET status = 'ready', lesson = ? WHERE id = ?", JSON.stringify(lesson), id),
    retry: (textId: string) => void run("UPDATE structures SET status = 'waiting' WHERE text_id = ? AND status = 'failed'", textId),
    setRemoved: (id: string, removed: boolean) => void run('UPDATE structures SET removed = ? WHERE id = ?', Number(removed), id),
    /** Counts a right sentence of the learner's own. The same sentence again proves nothing. */
    said(id: string, sentence: string): StructureRow {
      run('UPDATE structures SET right_count = right_count + 1, best = ? WHERE id = ? AND best IS NOT ?', sentence, id, sentence);
      return get(id);
    },
    /** Structures that can be practised but have no picture yet. */
    withoutPhoto: (): StructureRow[] => all("SELECT * FROM structures WHERE lesson IS NOT NULL AND removed = 0 AND json_extract(lesson, '$.card.image') IS NULL ORDER BY created_at DESC, position").map(toStructure),
    /** Structures whose lesson has no level and no verdict yet. */
    withoutWorth: (): StructureRow[] => all("SELECT * FROM structures WHERE lesson IS NOT NULL AND removed = 0 AND json_extract(lesson, '$.worth') IS NULL ORDER BY created_at DESC, position").map(toStructure),
    setWorth: (id: string, { cefr, worth }: Judgement) => void run("UPDATE structures SET lesson = json_set(lesson, '$.cefr', ?, '$.worth', json(?)) WHERE id = ? AND lesson IS NOT NULL", cefr, JSON.stringify(worth), id),
    /** Its card gets the picture too, unless it has one. */
    addPhoto(id: string, { image, queries }: Pick<CardData, 'image' | 'queries'>) {
      const values = [JSON.stringify(image), JSON.stringify(queries), id];
      run("UPDATE structures SET lesson = json_set(lesson, '$.card.image', json(?), '$.card.queries', json(?)) WHERE id = ? AND lesson IS NOT NULL", ...values);
      run("UPDATE cards SET data = json_set(data, '$.image', json(?), '$.queries', json(?)) WHERE id = (SELECT card_id FROM structures WHERE id = ?) AND json_extract(data, '$.image') IS NULL", ...values);
    },
    /** One that was just practised comes up tomorrow. False when it is there already. */
    joinReviews(id: string): boolean {
      const { lesson, cardId } = get(id);
      if (!lesson || cardId) return false;
      run('UPDATE structures SET card_id = ? WHERE id = ?', addCard(lesson.card, now() + DAY), id);
      return true;
    },
    /** Takes back `joinReviews`. A card that was reviewed since stays. */
    leaveReviews: (id: string) => void run('DELETE FROM cards WHERE id = (SELECT card_id FROM structures WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM reviews WHERE card_id = cards.id)', id),
    /** Puts structures among the cards. Returns how many are new there. */
    addToCards: (ids: string[]): number => together(() => ids.reduce((n, id) => {
      const { lesson, cardId } = get(id);
      if (!lesson || cardId) return n;
      run('UPDATE structures SET card_id = ? WHERE id = ?', addCard(lesson.card), id);
      return n + 1;
    }, 0)),
  };
}
