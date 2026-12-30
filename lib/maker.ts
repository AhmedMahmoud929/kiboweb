import type { Batch, ProviderId } from './contract';
import { makeCard, type Progress } from './core/card';
import type { Deps } from './core/deps';
import { isAppError, type Reason } from './core/errors';
import type { Store } from './store';

const AT_ONCE = 4;

/** Makes waiting cards in the background, a few at a time. Nothing is lost by closing the page or the site. */
export function createMaker(store: Store, deps: () => Deps, now: () => number = Date.now, /** A card without a picture was written. */ onBare: () => void = () => {}) {
  let running = 0;
  let stopped: Reason | null = null;
  const progress = new Map<string, Progress>();

  const work = async () => {
    for (let card = stopped ? null : store.takeQueued(); card; card = stopped ? null : store.takeQueued()) {
      const { id, input, context, learning, sure } = card;
      const started = now();
      try {
        const made = await makeCard(deps(), {
          text: input, context, sure, learning, native: store.nativeIn(learning), level: store.levelIn(learning), isKnown: (term) => store.isKnown(term, id), onProgress: (now) => void progress.set(id, now),
        });
        if (made.status === 'ok') {
          store.setMade(id, made.card);
          store.noteCardTime((now() - started) / 1000);
          if (!made.card.image) onBare();
        } else if (made.status === 'duplicate') store.setFailed(id, 'duplicate', made.term);
        else store.setFailed(id, 'not_found', made.suggestion);
      } catch (error) {
        if (!isAppError(error)) console.error(error);
        const reason = isAppError(error) ? error.reason : undefined;
        if (reason && reason !== 'bad_reply') {
          // The next word would fail in the same way, so the rest waits.
          stopped = reason;
          store.requeue(id);
        } else store.setFailed(id, 'unavailable', null);
      } finally {
        progress.delete(id);
      }
    }
  };

  return {
    /** Safe to call at any time; does nothing when there is no work or enough of it is running. */
    start() {
      stopped = null;
      for (; running < AT_ONCE; running++) void work().finally(() => running--);
    },
    get busy() {
      return running > 0;
    },
    batch(provider: ProviderId): Omit<Batch, 'photos' | 'fresh' | 'notes'> {
      const cards = store.batch().map(({ id, input, learning, status, error, detail, data }) => ({ id, input, learning, status: status as Batch['cards'][number]['status'], stage: progress.get(id)?.stage ?? null, photo: data?.image?.url ?? progress.get(id)?.photo ?? null, error, detail, owned: detail ? store.idOf(detail, id) : null, have: !!data?.worth?.instead && !!store.idOf(data.worth.instead, id), data }));
      const left = cards.filter((c) => c.status === 'queued' || c.status === 'making').length;
      const each = store.cardTime();
      return { cards, stopped: stopped && left ? { reason: stopped, provider } : null, secondsLeft: left && each ? Math.ceil(left / AT_ONCE) * each : null };
    },
  };
}
