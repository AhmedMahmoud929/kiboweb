import { OWNED, type NextStep } from './contract';
import { photoOf } from './core/pictures';
import { nextUp } from './core/practice';
import { frameText } from './core/frame';
import type { createStories } from './stories';
import type { Store } from './store';
import { count } from './client/format';
import { endOfDay } from "./days";

/** The one thing that was begun and is worth going on with: today's story, a structure with one line to go, or an episode left in the middle. Then something to say. */
export function nextStep(store: Store, stories: ReturnType<typeof createStories>, { story: withStory = true, fresh = false } = {}): NextStep | null {
  const { state, story } = stories.today(store.settings().jobs.write.provider);
  if (withStory && state === 'ready' && story)
    return { kind: 'story', title: story.title, left: `${story.total > 1 ? `Chapter ${story.chapter.number}, ` : ''}about ${count(story.chapter.minutes, 'minute')}`, href: `/story/${story.chapter.id}`, image: null };
  const begun = nextUp(store.structures.all().filter((s) => s.lesson && s.right > 0 && s.right < OWNED), [])[0];
  if (begun) return { kind: 'structure', title: frameText(begun.frame), left: 'One more line and it is yours', href: `/practice?one=${begun.id}`, image: begun.lesson?.card.image?.url ?? null };
  const talk = store.talks.ready().find((t) => t.kind === 'chat' && t.open) ?? store.talks.ready().find((t) => t.kind === 'chat');
  const said = (left: string): NextStep | null => talk ? { kind: 'talk', title: talk.title, left, href: `/talk/${talk.id}`, image: talk.image } : null;
  if (talk?.open) return said('A conversation you began');
  const episode = store.settings().learning === 'en' ? store.episodes.halfway() : null;
  if (episode) return { kind: 'episode', title: episode.name, left: `${count(Math.max(1, Math.round((episode.seconds - episode.at) / 60)), 'minute')} left`, href: `/episode/${episode.id}`, image: photoOf(episode.id) };
  // Nothing was left in the middle: something new to begin.
  const unseen = fresh && nextUp(store.structures.all().filter((s) => s.lesson && !s.right), [])[0];
  if (unseen) return { kind: 'lesson', title: frameText(unseen.frame), left: 'A new structure, about 3 minutes', href: `/practice?one=${unseen.id}`, image: unseen.lesson?.card.image?.url ?? null };
  return store.talks.finishedAt(endOfDay(Date.now()) - 86_400_000).length ? null : said('A conversation, about 5 minutes');
}
