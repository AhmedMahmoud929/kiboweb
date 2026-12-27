import type { Deps } from './core/deps';
import { isAppError } from './core/errors';
import { newSituations } from './core/situations';
import type { Store } from './store';

/** Writes new situations for cards that became easy, and for older ones whose situations may not suit their word, one at a time in the background. Until they are there, a card keeps its old ones. */
export function createRefresher(store: Store, deps: () => Deps, onDone: () => void = () => {}) {
  let running = false;
  /** Cards whose reply could not be used. They are tried again after a restart. */
  const skipped = new Set<string>();
  const next = () => [...store.easyCards(), ...store.toneCards()].find((c) => !skipped.has(c.id));

  const work = async () => {
    for (let card = next(); card; card = next()) {
      try {
        if (store.setSituations(card, await newSituations(deps().ai, card.data, card.past))) store.toneDone(card.id);
      } catch (error) {
        if (!isAppError(error)) console.error(error);
        // The next card would fail in the same way. The next review tries again.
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
