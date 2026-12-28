import type { ProviderId, StoryRow, StoryToday } from './contract';
import type { Deps } from './core/deps';
import { isAppError, type Reason } from './core/errors';
import { minutesOf, OFFERED, writeChapter } from './core/story';
import { FEWEST_WORDS, nextGenre, nextTotal, pickWords } from './core/taste';
import { dayNumber } from './days';
import type { Store } from './store';
import type { createCovers } from './story-covers';

/** Structures in one chapter. More of them make people talk like a textbook. */
const FRAMES = 2;

/** Writes one chapter a day in the background, once someone opens the site. The next waits until the last was read. */
export function createStories(store: Store, deps: () => Deps, covers?: Pick<ReturnType<typeof createCovers>, 'start' | 'isDrawing'>) {
  const { stories } = store;
  let writing = false;
  let stopped: Reason | null = null;

  const unread = (list: StoryRow[]) => list.flatMap((s) => s.chapters.filter((c) => c.readAt === null).map((chapter) => ({ story: s, chapter })))[0];
  const lastRead = (list: StoryRow[]) => Math.max(0, ...list.flatMap((s) => s.chapters.map((c) => c.readAt ?? 0)));
  /** The story whose next chapter is still to be written. */
  const goesOn = (list: StoryRow[]) => list.find((s) => s.chapters.length < s.total);

  const write = async () => {
    const list = stories.list();
    const { learning, native } = store.settings();
    const { length, shape, genres, likes } = stories.taste();
    const running = goesOn(list);
    const old = list.flatMap((s) => s.chapters).sort((a, b) => b.createdAt - a.createdAt).slice(0, 2);
    const now = Date.now();
    const words = pickWords(stories.candidates(), { now, size: OFFERED[length], frames: FRAMES, recent: { terms: old.flatMap((c) => c.data.words.map((w) => w.term)), at: old[0]?.createdAt ?? 0 } })
      .map(({ cardId, term, gloss, native: meaning }) => ({ cardId, term, gloss, native: meaning }));
    const { ai } = deps();
    if (running) {
      const number = running.chapters.length + 1;
      const { chapter } = await writeChapter(ai, {
        ...running, number, length, likes: '', words, before: [], soFar: { title: running.title, plan: stories.planOf(running.id), chapters: running.chapters.map((c) => c.data) },
      });
      return stories.addChapter(running.id, number, chapter);
    }
    const story = { learning, native, level: store.levelIn(learning), genre: nextGenre(genres, list.map((s) => s.genre)), total: nextTotal(shape, list[0]?.total ?? null) };
    stories.start(story, await writeChapter(ai, { ...story, number: 1, length, likes, words, before: list.map((s) => `${s.title}: ${s.chapters[0]?.data.teaser ?? ''}`), soFar: null }));
    covers?.start();
  };
  const start = () => {
    if (writing) return;
    writing = true;
    stopped = null;
    void write().catch((error: unknown) => {
      if (!isAppError(error)) console.error(error);
      stopped = (isAppError(error) && error.reason) || 'other';
    }).finally(() => { writing = false; });
  };
  const enough = () => stories.candidates().filter((c) => c.reps > 0).length >= FEWEST_WORDS;

  const today = (provider: ProviderId): StoryToday => {
    const nothing = { seen: stories.isSeen(), story: null, stopped: null };
    if (!stories.isOpen()) return { ...nothing, state: 'off' };
    if (!stories.chosen()) return { ...nothing, state: 'found' };
    const list = stories.list();
    const open = unread(list);
    const about = (story: StoryRow, chapter: StoryRow['chapters'][number]) => ({
      id: story.id, title: story.title, genre: story.genre, total: story.total, cover: story.cover, drawing: covers?.isDrawing(story.id) ?? false, more: story.total - chapter.number,
      chapter: { id: chapter.id, number: chapter.number, teaser: chapter.data.teaser, minutes: minutesOf(chapter.data, story.level) },
    });
    if (open) return { ...nothing, state: 'ready', story: about(open.story, open.chapter) };
    if (writing) return { ...nothing, state: 'writing' };
    if (stopped) return { ...nothing, state: 'idle', stopped: { reason: stopped, provider } };
    const last = lastRead(list);
    if (last && dayNumber(last) === dayNumber(Date.now())) {
      const [story, chapter] = list.flatMap((s) => s.chapters.map((c) => [s, c] as const)).reduce((a, b) => ((b[1].readAt ?? 0) > (a[1].readAt ?? 0) ? b : a));
      return { ...nothing, state: 'read', story: about(story, chapter) };
    }
    return { ...nothing, state: enough() ? 'idle' : 'few' };
  };
  return {
    today,
    /** Writes today's chapter when it is due, or the next one at once when it is asked for. */
    write(provider: ProviderId, sooner: boolean): StoryToday {
      const { state } = today(provider);
      if (state === 'idle' || (sooner && state === 'read' && enough())) start();
      return today(provider);
    },
    /** Something else instead of the story that is open. */
    another(provider: ProviderId): StoryToday {
      const list = stories.list();
      const story = unread(list)?.story ?? goesOn(list);
      if (story && !writing) {
        stories.drop(story.id);
        start();
      }
      return today(provider);
    },
    get busy() {
      return writing;
    },
  };
}
