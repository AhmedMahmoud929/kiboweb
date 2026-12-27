import type { Episode, Lesson, Topic } from '../contract';
import { draw } from './drawing';
import { SOURCE_INFO } from './sources';

export const photoOf = (video: string) => `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
/** The picture of an episode: the one it brings, that of its video, or one drawn for it. */
export function coverOf({ id, source, name, topic, audio, image }: Pick<Episode, 'id' | 'source' | 'name' | 'topic' | 'audio'> & { image: string | null }): string {
  if (image) return image;
  if (audio === null) return photoOf(id);
  return `data:image/svg+xml,${encodeURIComponent(draw(name, [symbolOf({ source, name, topic }), '🎧']))}`;
}
/** Podcasts send square pictures, videos wide ones. */
export const isSquare = (image: string) => !image.startsWith('data:') && !image.startsWith('https://i.ytimg.com/');
/** What an episode is about, or something of its source's country. */
export function symbolOf({ source, name, topic }: Pick<Episode, 'source' | 'name' | 'topic'>): string {
  const { symbols } = SOURCE_INFO[source];
  const sum = [...name].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0);
  return topic ? TOPIC_SYMBOLS[topic] : symbols[sum % symbols.length] ?? '';
}
const TOPIC_SYMBOLS: Record<Topic, string> = {
  language: '💬', mind: '🧠', health: '🩺', food: '🍲', nature: '🌿', science: '🔬', tech: '💻', money: '💼', people: '👥', history: '🏛️', arts: '🎨', riddles: '🧩',
};
/** The large one, which not every video has, and a small one of the same shape. */
export const stillsOf = (video: string) => ['maxresdefault', 'mqdefault'].map((size) => `https://i.ytimg.com/vi/${video}/${size}.jpg`);

/** Every picture there is for a structure, the best first. The last one is drawn here, so there is always one. */
export function picturesOf(lesson: Lesson | null, video: string | null, first: 'photo' | 'video' = 'photo'): string[] {
  const photo = lesson?.card.image ? [lesson.card.image.url] : [];
  const still = video ? stillsOf(video) : [];
  return [...(first === 'photo' ? [...photo, ...still] : [...still, ...photo]), `data:image/svg+xml,${encodeURIComponent(draw(lesson?.card.term ?? '', []))}`];
}
