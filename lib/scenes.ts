import type { Deps } from './core/deps';
import { isAppError } from './core/errors';
import { describeScenes } from './core/scenes';
import type { Store } from './store';

const AT_ONCE = 8;

/** Finds what to draw for each situation of the cards that have a drawing and no photo, in the background. What is left is done the next time. */
export function createScenes(store: Store, deps: () => Deps) {
  let running = false;
  const work = async () => {
    for (let cards = store.withoutScenes(AT_ONCE); cards.length; cards = store.withoutScenes(AT_ONCE)) {
      const drawn = cards.flatMap(({ id, data }) => (data ? [{ id, situations: data.situations }] : []));
      const found = await describeScenes(deps().ai, drawn);
      drawn.forEach(({ id, situations }, i) => { const emoji = found.get(i); if (emoji) store.setScenes(id, situations, emoji); });
      // The same cards would be asked for again and again.
      if (found.size < cards.length) return;
    }
  };
  return {
    /** Safe to call at any time. */
    start() {
      if (running) return;
      running = true;
      void work().catch((error: unknown) => { if (!isAppError(error)) console.error(error); }).finally(() => { running = false; });
    },
    get busy() {
      return running;
    },
  };
}
