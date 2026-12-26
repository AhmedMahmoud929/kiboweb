import { SOURCES, type EpisodeCard, type EpisodeFilter, type EpisodeList, type EpisodeState, type LibraryState, type ProviderId, type SourceId, type StoryWord } from './contract';
import type { Deps } from './core/deps';
import { matchFeed, metIn, nameOf, saidIn } from './core/episodes';
import { isAppError, type Reason } from './core/errors';
import { writeQuiz } from './core/quiz';
import type { EpisodeLine } from './episode-store';
import { fetchFeed, fetchLines, fetchList } from './library-source';
import type { Store } from './store';

const DAY = 86_400_000;
const PAGE = 24;
/** The newest episodes whose text is read ahead, so that the ones with the learner's words can be found. */
const AHEAD = 20;
const PICKS = 4;
/** Texts are read ahead slowly: nobody is waiting, and a burst of requests gets refused. */
const PAUSE = 4000;

const wait = (ms: number) => new Promise<void>((resolve) => void setTimeout(resolve, ms).unref());

/** The library of ready episodes: its lists and texts are fetched on this computer, in the background. */
export function createLibrary(store: Store, deps: () => Deps, { get = fetch, pause = PAUSE }: { get?: typeof fetch; pause?: number } = {}) {
  const { episodes, stories } = store;
  let working: Promise<void> | null = null;
  let failed = false;
  let ahead = false;
  const reading = new Map<string, Promise<void>>();
  const refused = new Set<string>();
  const writing = new Set<string>();
  const stopped = new Map<string, Reason>();
  /** The learner's words in each text, kept until the words or the texts change. */
  let met = { key: '', of: new Map<string, StoryWord[]>() };

  const words = (): StoryWord[] => stories.candidates().map(({ cardId, term, gloss, native }) => ({ cardId, term, gloss, native }));
  const mineIn = (): Map<string, StoryWord[]> => {
    const said = episodes.said();
    const mine = words();
    const key = `${said.size} ${mine.map((w) => w.term).join('|')}`;
    if (key !== met.key) met = { key, of: new Map([...said].map(([id, lines]) => [id, metIn(saidIn(lines), mine)])) };
    return met.of;
  };

  const describe = async () => {
    const list = episodes.list().filter((e) => e.source === 'bbc');
    const feed = matchFeed(list.map((e) => e.name), await fetchFeed(get));
    episodes.describe(list.flatMap(({ id }, i) => (feed[i] ? [{ id, item: feed[i] }] : [])));
  };
  const look = async (source: SourceId) => {
    const first = !episodes.checkedAt(source);
    for await (const videos of fetchList(source, get)) {
      const added = episodes.add(source, videos, first ? 'last' : 'first');
      // Once the lists are here, only the newest page can bring something.
      if (!first && added < videos.length) break;
    }
    episodes.setChecked(source);
    // The descriptions are welcome, not needed.
    if (source === 'bbc') await describe().catch(() => {});
  };
  const lookAll = async () => {
    const old = SOURCES.filter((s) => Date.now() - episodes.checkedAt(s) > DAY);
    const results = await Promise.allSettled(old.map(look));
    results.forEach((r) => { if (r.status === 'rejected' && !isAppError(r.reason)) console.error(r.reason); });
    failed = results.some((r) => r.status === 'rejected');
  };
  const getText = (id: string): Promise<void> => {
    const running = reading.get(id);
    if (running) return running;
    const job = fetchLines(episodes.get(id), get).then((lines) => { refused.delete(id); episodes.setLines(id, lines); }, (error: unknown) => {
      if (!isAppError(error)) console.error(error);
      refused.add(id);
    }).finally(() => reading.delete(id));
    reading.set(id, job);
    return job;
  };
  /** One text after the other, and it ends for today at the first refusal of a source. */
  const readAhead = async () => {
    const have = episodes.said();
    const lists = SOURCES.map((s) => episodes.list().filter((e) => e.source === s).slice(0, AHEAD).filter((e) => !have.has(e.id)));
    await Promise.all(lists.map(async (list) => {
      for (const { id } of list) {
        await getText(id);
        if (refused.has(id)) return;
        await wait(pause);
      }
    }));
  };

  const card = (e: EpisodeLine, mine: Map<string, StoryWord[]>): EpisodeCard => ({
    id: e.id, source: e.source, name: e.name, speaker: e.speaker, topic: e.topic, seconds: e.seconds, at: e.at, score: e.score, saved: e.saved,
    state: e.watchedAt !== null ? 'watched' : e.openedAt !== null ? 'started' : 'new', mine: mine.get(e.id)?.length ?? null,
  });
  /** First the ones with the most of the learner's words, then what they like to watch, then the newest. Both sources take turns. */
  const picks = (mine: Map<string, StoryWord[]>): LibraryState['picks'] => {
    const list = episodes.list();
    const liked = new Map<string, number>();
    for (const e of list) if (e.watchedAt !== null && e.topic) liked.set(e.topic, (liked.get(e.topic) ?? 0) + 1);
    const ranked = SOURCES.map((source) => list.filter((e) => e.source === source && e.openedAt === null).map((e, i) => {
      const count = mine.get(e.id)?.length ?? 0;
      return { e, count, score: count * 3 + Math.min(3, liked.get(e.topic ?? '') ?? 0) * 2 + Math.max(0, 3 - i / 4) };
    }).sort((a, b) => b.score - a.score).slice(0, PICKS / SOURCES.length));
    return ranked.flat().sort((a, b) => b.score - a.score).map(({ e, count }) => ({
      ...card(e, mine), why: count ? `${count} of your words` : liked.has(e.topic ?? '') ? 'Like what you watched' : 'New',
    }));
  };
  const write = async (id: string) => {
    if (writing.has(id)) return;
    const { lines, quiz } = episodes.get(id);
    if (quiz || !lines) return;
    writing.add(id);
    stopped.delete(id);
    const { learning, native } = store.settings();
    try {
      episodes.setQuiz(id, await writeQuiz(deps().ai, { said: saidIn(lines), known: words().map((w) => w.term), level: store.levelIn(learning), learning, native }));
    } catch (error) {
      if (!isAppError(error)) console.error(error);
      stopped.set(id, (isAppError(error) && error.reason) || 'other');
    } finally {
      writing.delete(id);
    }
  };

  return {
    /** Looks for new episodes once a day, when someone opens the library. */
    open(again = false) {
      if (working || (failed && !again)) return;
      failed = false;
      working = lookAll().finally(() => { working = null; });
      if (ahead) return;
      ahead = true;
      void working.then(readAhead).catch((error: unknown) => console.error(error));
    },
    /** Resolves when the lists are here: for the tests. */
    settled: () => working ?? Promise.resolve(),
    state(): LibraryState {
      const list = episodes.list();
      const mine = mineIn();
      const counts = Object.fromEntries(SOURCES.map((s) => [s, list.filter((e) => e.source === s).length])) as Record<SourceId, number>;
      const missing = SOURCES.some((s) => !episodes.checkedAt(s));
      return {
        state: missing && working ? 'getting' : failed && !list.length ? 'failed' : 'ready', counts, picks: picks(mine),
        going: list.filter((e) => e.openedAt !== null && e.watchedAt === null).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)).slice(0, 2).map((e) => card(e, mine)),
      };
    },
    find({ source, topic, show, q, from }: EpisodeFilter): EpisodeList {
      const wanted = q.toLowerCase().split(/\s+/).filter(Boolean);
      const lists = SOURCES.filter((s) => !source || s === source).map((s) => episodes.list().filter((e) => {
        if (e.source !== s || (topic && e.topic !== topic) || (show === 'saved' && !e.saved) || (show === 'new' && e.watchedAt !== null) || (show === 'watched' && e.watchedAt === null)) return false;
        const text = `${e.title} ${e.about}`.toLowerCase();
        return wanted.every((w) => text.includes(w));
      }));
      // Newest first in each source; together, they take turns.
      const [one = [], two = []] = lists;
      const all = two.length ? Array.from({ length: Math.max(one.length, two.length) }, (_, i) => [one[i], two[i]]).flat().filter((e) => e !== undefined) : one;
      const mine = mineIn();
      return { total: all.length, episodes: all.slice(from, from + PAGE).map((e) => card(e, mine)) };
    },
    /** One episode. Its text is fetched when it is opened. */
    episode(id: string, provider: ProviderId): EpisodeState {
      const { quiz, ...episode } = episodes.get(id);
      if (!episode.lines && !refused.has(id)) void getText(id);
      const reason = stopped.get(id);
      return {
        episode, quiz, mine: episode.lines ? metIn(saidIn(episode.lines), words()) : [],
        text: episode.lines ? 'ready' : refused.has(id) ? 'refused' : 'getting', writing: writing.has(id), stopped: reason ? { reason, provider } : null,
      };
    },
    again: (id: string) => void refused.delete(id),
    /** Prepares the questions, once. */
    ask: (id: string) => void write(id),
    /** Hands what was said to Structures, once. */
    toStructures(id: string): string {
      const { textId, lines, source, title } = episodes.get(id);
      if (textId) return textId;
      const cues = lines ?? [];
      const text = store.structures.addText(saidIn(cues), { id, title: nameOf({ source, title }).name, cues: cues.some((c) => c.to > 0) ? cues : [] });
      episodes.setText(id, text);
      return text;
    },
  };
}
