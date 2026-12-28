import { pictureOfMoment, searchesFor } from './core/card';
import type { Deps } from './core/deps';
import { isAppError } from './core/errors';
import type { EasyCard, Store } from './store';

/** Finds a picture for each situation that was written after its card, one card at a time in the background. Until it is there, the picture of the card stays. */
export function createMomentPictures(store: Store, deps: () => Deps, onDone: () => void = () => {}) {
  let running = false;
  /** Cards that could not be finished. They are tried again after a restart. */
  const skipped = new Set<string>();
  const next = () => store.withoutMomentPictures().find((c) => !skipped.has(c.id));

  /** False when no photo site answered: the next card would fail in the same way. */
  const illustrate = async ({ id, data, past }: EasyCard): Promise<boolean> => {
    const seen = [data, ...data.situations, ...past].flatMap(({ image }) => (image?.page ? [image.page] : []));
    for (const search of await searchesFor(deps(), data, data.situations.filter((s) => !s.image))) {
      const image = await pictureOfMoment(deps(), search, seen);
      if (image === 'no-site') return false;
      if (image.page) seen.push(image.page);
      store.setMomentPicture(id, search.situation, { image, emoji: search.emoji });
    }
    return true;
  };
  const work = async () => {
    for (let card = next(); card; card = next()) {
      try {
        if (!(await illustrate(card))) return;
        const { id } = card;
        const now = store.withoutMomentPictures().find((c) => c.id === id);
        // Its situations may have been replaced meanwhile. The same ones would be asked for again and again.
        if (now && JSON.stringify(now.past) === JSON.stringify(card.past)) skipped.add(id);
      } catch (error) {
        if (!isAppError(error)) console.error(error);
        if (isAppError(error) && error.reason && error.reason !== 'bad_reply') return;
        skipped.add(card.id);
      }
    }
  };
  return {
    /** Safe to call at any time. */
    start() {
      if (running) return;
      running = true;
      void work().finally(() => { running = false; onDone(); });
    },
    get busy() {
      return running;
    },
  };
}
