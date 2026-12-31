import { type Episode, type EpisodeCard, type EpisodeFilter, type EpisodeList, type EpisodeRecord, type EpisodeState, type LibraryState, type ProviderId, type SourceId, type StoryWord, type Took } from './contract';
import type { Deps } from './core/deps';
import { sourcesOf } from './core/sources';
import { matchFeed, metIn, saidIn } from './core/episodes';
import { isAppError, type Reason } from './core/errors';
import { writeQuiz } from './core/quiz';
import type { EpisodeLine, Found } from './episode-store';
import { fetchFeed, fetchLines, fetchList, fetchPictures } from './library-source';
import type { Learning } from './languages';
import type { Store } from './store';

const DAY = 86_400_000;
const PAGE = 24;
/** The newest episodes whose text is read ahead, so that the ones with the learner's words can be found. */
const AHEAD = 20;
const PICKS = 4;
/** The finished ones that the first page shows. */
const LAST = 2;
/** Texts are read ahead slowly: nobody is waiting, and a burst of requests gets refused. */
const PAUSE = 4000;

const wait = (ms: number) => new Promise<void>((resolve) => void setTimeout(resolve, ms).unref());

/** Its text came with the list, and the times of a machine's are still to be put on it. */
const couldHaveTimes = ({ source, lines, script }: Pick<Episode, 'source' | 'lines' | 'script'>) => (source === 'slowgerman' || source === 'fluent') && script !== null && lines !== null && !lines.some((l) => l.to > 0);

/** The library of ready episodes: its lists and texts are fetched on this computer, in the background. */
export function createLibrary(store: Store, deps: () => Deps, { get = fetch, outside = get, pause = PAUSE }: { get?: typeof fetch; outside?: typeof fetch; pause?: number } = {}) {
  const { episodes, stories } = store;
  /** Each language has its own sources, and is looked after by itself. */
  const working = new Map<Learning, Promise<void>>();
  const failed = new Set<Learning>();
  const ahead = new Set<Learning>();
  const speaking = () => store.settings().learning;
  const reading = new Map<string, Promise<void>>();
  const refused = new Set<string>();
  /** Asked for since the start, with an answer or without. */
  const looked = new Set<string>();
  const writing = new Set<string>();
  const stopped = new Map<string, Reason>();
  /** The learner's words in each text, kept until the words or the texts change. */
  let met = { key: '', of: new Map<string, StoryWord[]>() };

  const words = (): StoryWord[] => stories.candidates().map(({ cardId, term, gloss, native }) => ({ cardId, term, gloss, native }));
  const mineIn = (): Map<string, StoryWord[]> => {
    const learning = speaking();
    const said = episodes.said(sourcesOf(learning));
    const mine = words();
    const key = `${learning} ${said.size} ${mine.map((w) => w.term).join('|')}`;
    if (key !== met.key) met = { key, of: new Map([...said].map(([id, lines]) => [id, metIn(saidIn(lines), mine, learning)])) };
    return met.of;
  };

  const describe = async () => {
    const list = episodes.list().filter((e) => e.source === 'bbc');
    const feed = matchFeed(list.map((e) => e.name), await fetchFeed(get));
    episodes.describe(list.flatMap(({ id }, i) => (feed[i] ? [{ id, item: feed[i] }] : [])));
  };
  const look = async (source: SourceId) => {
    const first = !episodes.checkedAt(source);
    const podcast: Found[] = [];
    for await (const videos of fetchList(source, get)) {
      podcast.push(...videos.filter((v) => v.audio));
      const added = episodes.add(source, videos, first ? 'last' : 'first');
      // Once the lists are here, only the newest page can bring something.
      if (!first && added < videos.length) break;
    }
    episodes.setChecked(source);
    // The descriptions and pictures are welcome, not needed.
    if (source === 'bbc') await describe().catch(() => {});
    if (podcast.length) await fetchPictures(source, podcast, get).then(episodes.setImages, () => {});
  };
  const lookAll = async (learning: Learning) => {
    const old = sourcesOf(learning).filter((s) => Date.now() - episodes.checkedAt(s) > DAY || episodes.bare(s));
    const results = await Promise.allSettled(old.map(look));
    results.forEach((r) => { if (r.status === 'rejected' && !isAppError(r.reason)) console.error(r.reason); });
    if (results.some((r) => r.status === 'rejected')) failed.add(learning);
  };
  const getText = (id: string): Promise<void> => {
    const running = reading.get(id);
    if (running) return running;
    looked.add(id);
    const job = fetchLines(episodes.get(id), get, outside).then((lines) => { refused.delete(id); episodes.setLines(id, lines); }, (error: unknown) => {
      if (!isAppError(error)) console.error(error);
      refused.add(id);
    }).finally(() => reading.delete(id));
    reading.set(id, job);
    return job;
  };
  /** One text after the other, and it ends for today at the first refusal of a source. */
  const readAhead = async (learning: Learning) => {
    const have = episodes.said(sourcesOf(learning));
    const lists = sourcesOf(learning).map((s) => episodes.list().filter((e) => e.source === s).slice(0, AHEAD).filter((e) => !have.has(e.id)));
    await Promise.all(lists.map(async (list) => {
      for (const { id } of list) {
        await getText(id);
        if (refused.has(id)) return;
        await wait(pause);
      }
    }));
  };

  const card = (e: EpisodeLine, mine: Map<string, StoryWord[]>, took: Map<string, Took>): EpisodeCard => ({
    id: e.id, source: e.source, name: e.name, speaker: e.speaker, topic: e.topic, series: e.series, seconds: e.seconds, at: e.at, score: e.score, saved: e.saved, image: e.image,
    state: e.watchedAt !== null ? 'watched' : e.openedAt !== null ? 'started' : 'new', mine: mine.get(e.id)?.length ?? null,
    watchedAt: e.watchedAt, took: took.get(e.id) ?? null,
  });
  /** Opened or finished, in the language of the pages. The last one first. */
  const opened = () => { const sources = sourcesOf(speaking()); return episodes.list().filter((e) => sources.includes(e.source) && (e.openedAt !== null || e.watchedAt !== null)).sort((a, b) => (b.watchedAt ?? b.openedAt ?? 0) - (a.watchedAt ?? a.openedAt ?? 0)); };
  /** First the ones with the most of the learner's words, then what they like to watch, then the newest. Every source has one among them. */
  const picks = (mine: Map<string, StoryWord[]>, took: Map<string, Took>): LibraryState['picks'] => {
    const sources = sourcesOf(speaking());
    const list = episodes.list();
    const liked = new Map<string, number>();
    for (const e of list) if (e.watchedAt !== null && e.topic) liked.set(e.topic, (liked.get(e.topic) ?? 0) + 1);
    const ranked = sources.map((source) => list.filter((e) => e.source === source && e.openedAt === null).map((e, i) => {
      const count = mine.get(e.id)?.length ?? 0;
      return { e, count, score: count * 3 + Math.min(3, liked.get(e.topic ?? '') ?? 0) * 2 + Math.max(0, 3 - i / 4) };
    }).sort((a, b) => b.score - a.score));
    // One of each source first, then the best of the rest.
    const chosen = ranked.flatMap((r) => r.slice(0, 1)).slice(0, PICKS);
    const rest = ranked.flatMap((r) => r.slice(1)).sort((a, b) => b.score - a.score);
    return [...chosen, ...rest.slice(0, PICKS - chosen.length)].sort((a, b) => b.score - a.score).map(({ e, count }) => ({
      ...card(e, mine, took), why: count ? `${count} of your words` : liked.has(e.topic ?? '') ? 'Like what you watched' : 'New',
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
      const learning = speaking();
      if (working.has(learning) || (failed.has(learning) && !again)) return;
      failed.delete(learning);
      const work = lookAll(learning).finally(() => working.delete(learning));
      working.set(learning, work);
      if (ahead.has(learning)) return;
      ahead.add(learning);
      void work.then(() => readAhead(learning)).catch((error: unknown) => console.error(error));
    },
    /** Resolves when the lists are here: for the tests. */
    settled: () => working.get(speaking()) ?? Promise.resolve(),
    state(): LibraryState {
      const learning = speaking();
      const sources = sourcesOf(learning);
      const list = episodes.list().filter((e) => sources.includes(e.source));
      const mine = mineIn();
      const took = episodes.took();
      const finished = opened().filter((e) => e.watchedAt !== null);
      const missing = sources.some((s) => !episodes.checkedAt(s));
      return {
        state: missing && working.has(learning) ? 'getting' : failed.has(learning) && !list.length ? 'failed' : 'ready', sources, total: list.length, topics: list.some((e) => e.topic),
        series: [...new Set(list.flatMap((e) => e.series ?? []))], picks: picks(mine, took),
        finished: finished.slice(0, LAST).map((e) => card(e, mine, took)), done: finished.length,
        going: list.filter((e) => e.openedAt !== null && e.watchedAt === null).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)).slice(0, 2).map((e) => card(e, mine, took)),
      };
    },
    find({ source, topic, series, show, q, from }: EpisodeFilter): EpisodeList {
      const wanted = q.toLowerCase().split(/\s+/).filter(Boolean);
      const lists = sourcesOf(speaking()).filter((s) => !source || s === source).map((s) => episodes.list().filter((e) => {
        if (e.source !== s || (topic && e.topic !== topic) || (series && e.series !== series) || (show === 'saved' && !e.saved) || (show === 'new' && e.watchedAt !== null) || (show === 'watched' && e.watchedAt === null)) return false;
        const text = `${e.title} ${e.about} ${e.series ?? ''}`.toLowerCase();
        return wanted.every((w) => text.includes(w));
      }));
      // Newest first in each source; together, they take turns.
      const all = Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat();
      const mine = mineIn();
      const took = episodes.took();
      return { total: all.length, episodes: all.slice(from, from + PAGE).map((e) => card(e, mine, took)) };
    },
    /** Every episode that was opened, with what was done with it. */
    yours(): EpisodeCard[] {
      const mine = mineIn();
      const took = episodes.took();
      return opened().map((e) => card(e, mine, took));
    },
    /** All that was done with one episode. */
    record(id: string): EpisodeRecord {
      const episode = episodes.get(id);
      const { said, lines } = episodes.shadowed(id);
      const { textId, stars } = episode;
      const status = textId && store.structures.text(textId).status;
      return {
        episode: card(episode, mineIn(), episodes.took()), words: store.takenFrom(id), textId, reading: status === 'waiting' || status === 'reading',
        structures: textId ? store.structures.of(textId).map(({ id: one, frame, line, right, cardId }) => ({ id: one, frame, line, right, cardId })) : [],
        said, lines, stars: stars.flatMap((at) => episode.lines?.[at]?.text ?? []),
      };
    },
    /** One episode. Its text is fetched when it is opened. */
    episode(id: string, provider: ProviderId): EpisodeState {
      const { quiz, ...episode } = episodes.get(id);
      if ((!episode.lines || (couldHaveTimes(episode) && !looked.has(id))) && !refused.has(id)) void getText(id);
      const reason = stopped.get(id);
      return {
        episode, quiz, mine: episode.lines ? metIn(saidIn(episode.lines), words(), speaking()) : [], shadowed: episodes.shadowed(id).is,
        text: reading.has(id) ? 'getting' : episode.lines ? 'ready' : 'refused', writing: writing.has(id), stopped: reason ? { reason, provider } : null,
      };
    },
    again: (id: string) => void refused.delete(id),
    /** Prepares the questions, once. */
    ask: (id: string) => void write(id),
    /** Hands what was said to Structures, once. */
    toStructures(id: string): string {
      const { textId, lines, name, audio } = episodes.get(id);
      if (textId) return textId;
      const cues = lines ?? [];
      const text = store.structures.addText(saidIn(cues), { id, title: name, ...(audio && { audio }), cues: cues.some((c) => c.to > 0) ? cues : [] });
      episodes.setText(id, text);
      return text;
    },
  };
}
