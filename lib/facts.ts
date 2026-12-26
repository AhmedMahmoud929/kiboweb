import type { Deps } from './core/deps';
import { isAppError } from './core/errors';
import { describe } from './core/facts';
import type { Store } from './store';

const AT_ONCE = 20;

/** Looks up the facts of cards that were made before cards had them, in the background. What is left is done at the next start. */
export function createFacts(store: Store, deps: () => Deps) {
  const work = async () => {
    for (let cards = store.withoutFacts(AT_ONCE); cards.length; cards = store.withoutFacts(AT_ONCE)) {
      const words = cards.flatMap(({ id, learning, data }) => (data ? [{ id, learning, data }] : []));
      const [first] = words;
      if (!first) return;
      const found = await describe(deps().ai, first.learning, words.map((w) => w.data));
      words.forEach((w, i) => { const facts = found.get(i); if (facts) store.setFacts(w.id, facts); });
      // The same words would be asked for again and again.
      if (found.size < words.length) return;
    }
  };
  return { start: () => work().catch((error: unknown) => { if (!isAppError(error)) console.error(error); }) };
}
