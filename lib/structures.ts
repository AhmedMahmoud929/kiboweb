import type { Moment, ProviderId, StructureRow, TextRow, TextState } from './contract';
import { momentOf } from './core/cues';
import { pictureFor } from './core/card';
import type { Deps } from './core/deps';
import { isAppError, type Reason } from './core/errors';
import { findStructures, judgeStructures, writeLesson } from './core/structures';
import type { Store } from './store';

const AT_ONCE = 4;
/** Structures judged in one request. */
const JUDGED_AT_ONCE = 10;

/** The YouTube video of a text; audio has none. */
export const videoIn = (video: TextRow['video']): string | null => (video && !video.audio ? video.id : null);
/** Where in the video of a text its structures were said. */
export function momentsOf(video: TextRow['video'], structures: StructureRow[]): Record<string, Moment> {
  if (!video) return {};
  return Object.fromEntries(structures.flatMap(({ id, lesson }) => {
    const at = lesson && momentOf(video.cues, lesson.line);
    return at ? [[id, { video: video.id, ...(video.audio && { audio: video.audio }), ...at }]] : [];
  }));
}

/** Reads texts and writes the lessons of their structures in the background, like the maker does with cards. */
export function createStructures(store: Store, deps: () => Deps) {
  const { structures } = store;
  let running = 0;
  let stopped: Reason | null = null;
  let looking = false;
  let judging = false;

  /** Finds the places in which structures are said, one after the other. What fails is tried again with the next text or start. */
  const findPhotos = async () => {
    if (looking) return;
    looking = true;
    const tried = new Set<string>();
    for (let next = structures.withoutPhoto()[0]; next?.lesson; next = structures.withoutPhoto().find((s) => !tried.has(s.id))) {
      tried.add(next.id);
      try {
        const picture = await pictureFor(deps(), next.lesson.card);
        if (picture === 'no-site') break;
        structures.addPhoto(next.id, picture);
      } catch (error) {
        if (!isAppError(error)) console.error(error);
        else if (error.reason && error.reason !== 'bad_reply') break;
      }
    }
    looking = false;
  };

  /** Gives a level and a verdict to structures from before lessons had them. What fails is tried again with the next text or start. */
  const judge = async () => {
    if (judging) return;
    judging = true;
    const tried = new Set<string>();
    const left = () => structures.withoutWorth().flatMap(({ id, frame, lesson }) => (lesson && !tried.has(id) ? [{ id, frame, card: lesson.card }] : []));
    try {
      for (let all = left(); all[0]; all = left()) {
        const { learning, native } = all[0].card;
        const some = all.filter(({ card }) => card.learning === learning && card.native === native).slice(0, JUDGED_AT_ONCE);
        some.forEach(({ id }) => tried.add(id));
        const found = await judgeStructures(deps().ai, { learning, native, level: store.levelIn(learning) }, some.map(({ frame, card }) => ({ frame, gloss: card.gloss })));
        found.forEach((judged, i) => { const one = some[i]; if (one) structures.setWorth(one.id, judged); });
      }
    } catch (error) {
      if (!isAppError(error)) console.error(error);
    } finally {
      judging = false;
    }
  };

  /** Runs one job; `back` puts it back when the AI cannot answer now, `fail` when only this one failed. */
  const attempt = async (job: () => Promise<void>, back: () => void, fail: () => void) => {
    try {
      await job();
    } catch (error) {
      if (!isAppError(error)) console.error(error);
      const reason = isAppError(error) ? error.reason : undefined;
      if (reason && reason !== 'bad_reply') {
        stopped = reason;
        back();
      } else fail();
    }
  };
  const work = async () => {
    while (!stopped) {
      const text = structures.takeText();
      if (text) {
        const { id, learning } = text;
        await attempt(async () => {
          structures.setFound(id, await findStructures(deps().ai, { text: text.text, has: structures.frames(learning), level: store.levelIn(learning), learning }));
          start();
        }, () => structures.setText(id, 'waiting'), () => structures.setText(id, 'failed'));
        continue;
      }
      const next = structures.take();
      if (!next) {
        void findPhotos();
        void judge();
        return;
      }
      await attempt(async () => structures.setLesson(next.id, await writeLesson(deps().ai, { ...next.found, level: store.levelIn(next.learning), learning: next.learning, native: store.nativeIn(next.learning) })),
        () => structures.setStatus(next.id, 'waiting'), () => structures.setStatus(next.id, 'failed'));
    }
  };
  const start = () => {
    for (; running < AT_ONCE; running++) void work().finally(() => running--);
  };

  return {
    /** Safe to call at any time. */
    start() {
      stopped = null;
      start();
    },
    state(id: string, provider: ProviderId): TextState {
      const text = structures.text(id);
      const found = structures.of(id);
      const left = [text, ...found].some((x) => x.status === 'waiting' || x.status === 'reading' || x.status === 'writing');
      return { text: { ...text, video: videoIn(text.video) }, moments: momentsOf(text.video, found), structures: found, busy: left && !stopped, looking: looking || judging, stopped: stopped && left ? { reason: stopped, provider } : null };
    },
  };
}
