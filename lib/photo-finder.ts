import type { PhotoSearch, ProviderId } from './contract';
import { pictureFor } from './core/card';
import type { Deps } from './core/deps';
import { DRAWN } from './core/drawing';
import { isAppError, type Reason } from './core/errors';
import { problemOf, type Problem } from './providers';
import type { Store } from './store';

const AT_ONCE = 4;
const NO_SITE: Problem = { title: 'The photo sites couldn’t be reached.', fix: 'Check your internet connection. The search goes on by itself the next time cards are made.' };

/** Looks for the pictures of finished cards that have none, in the background. Only the picture of a card changes. */
export function createPhotoFinder(store: Store, deps: () => Deps, onDrawn: () => void = () => {}) {
  const waiting: string[] = [];
  const looking = new Set<string>();
  let running = 0;
  let total = 0;
  let found = 0;
  let drew = 0;
  let stopped: Reason | 'no-site' | null = null;
  // The next card would fail in the same way.
  const stop = (reason: Reason | 'no-site') => {
    stopped = reason;
    waiting.length = 0;
  };

  const work = async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      looking.add(id);
      try {
        const { data } = store.get(id);
        const had = data?.image;
        const picture = data && (!had || had.credit === DRAWN) ? await pictureFor(deps(), data) : null;
        if (picture === 'no-site') stop(picture);
        // One drawing is as good as another.
        else if (picture && !(had && picture.image.credit === DRAWN) && store.addPhoto(id, picture)) {
          found++;
          if (picture.image.credit === DRAWN) drew++;
        }
      } catch (error) {
        const reason = isAppError(error) ? error.reason : undefined;
        if (!isAppError(error)) console.error(error);
        // A removed card has no reason, and is only skipped.
        if (reason && reason !== 'bad_reply') stop(reason);
      } finally {
        looking.delete(id);
      }
    }
  };

  return {
    /** Adds the cards that are not being looked at yet. With `drawn`, also those that only have a drawing. */
    start(drawn = false) {
      if (!running) {
        total = 0;
        found = 0;
        drew = 0;
        stopped = null;
      }
      const next = [...store.withoutPhoto(), ...(drawn ? store.withoutPhoto(true) : [])].filter((id) => !looking.has(id) && !waiting.includes(id));
      waiting.push(...next);
      total += next.length;
      for (; running < Math.min(AT_ONCE, waiting.length + looking.size); running++) void work().finally(() => { if (!--running && drew) onDrawn(); });
    },
    isLooking: (id: string) => looking.has(id),
    state: (provider: ProviderId): PhotoSearch => ({ missing: store.withoutPhoto().length, drawn: store.withoutPhoto(true).length, total, left: waiting.length + looking.size, found, drew, problem: stopped && (stopped === 'no-site' ? NO_SITE : problemOf(stopped, provider)) }),
  };
}
