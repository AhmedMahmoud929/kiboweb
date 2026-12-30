// How the learner likes to watch episodes. Kept in a cookie, so that the page arrives the way it was left.
import { z } from 'zod';

/** The speeds one can choose from. */
export const PACE = { min: 0.5, max: 1.5, step: 0.05 };

const Watching = z.object({
  view: z.enum(['text', 'one']).catch('text'),
  pace: z.number().min(PACE.min).max(PACE.max).catch(1),
  /** How loud a song is, from 0 to 100. */
  volume: z.number().int().min(0).max(100).catch(100),
  /** The translation of the sentence stands under it. */
  meaning: z.boolean().catch(false),
  size: z.enum(['sentence', 'part']).catch('sentence'),
  /** What happens at the end of a sentence. */
  after: z.enum(['on', 'stop', 'again']).catch('on'),
  /** How often each sentence is shadowed. */
  rounds: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)]).catch(1),
  /** Whether shadowing goes on to the next sentence by itself. */
  onward: z.boolean().catch(false),
  /** A silence before speaking, to hear the sentence once more in one's head. */
  echo: z.boolean().catch(true),
});
export type Watching = z.infer<typeof Watching>;
export const WATCHING_COOKIE = 'watching';

export function readWatching(text: string | undefined): Watching {
  let data: unknown = {};
  try {
    data = JSON.parse(decodeURIComponent(text ?? '{}'));
  } catch {
    // Not ours, or cut off: the usual way then.
  }
  return Watching.parse(data && typeof data === 'object' ? data : {});
}
