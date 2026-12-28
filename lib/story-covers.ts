import { drawCover } from './core/cover';
import type { Deps } from './core/deps';
import { isAppError } from './core/errors';
import type { Store } from './store';

/** Draws a cover for every story that has none, one after another in the background. A story never waits for its cover. */
export function createCovers(store: Store, deps: () => Deps) {
  const { stories } = store;
  let running = false;
  let drawing: string | null = null;
  const work = async () => {
    for (let story = stories.withoutCover(); story; story = stories.withoutCover()) {
      drawing = story.id;
      const { ai, saveDrawing } = deps();
      try {
        stories.setCover(story.id, saveDrawing(await drawCover(ai, story)));
      } catch (error) {
        // Without the AI the next start goes on. A drawing that came out wrong twice would do so again: that story keeps the scene of its kind.
        if (!isAppError(error) || (error.reason !== 'bad_reply' && error.reason !== 'timeout')) throw error;
        stories.setCover(story.id, '');
      }
    }
  };
  return {
    /** Safe to call at any time. */
    start() {
      if (running) return;
      running = true;
      void work().catch((error: unknown) => { if (!isAppError(error)) console.error(error); }).finally(() => { running = false; drawing = null; });
    },
    isDrawing: (id: string) => drawing === id,
    get busy() {
      return running;
    },
  };
}
