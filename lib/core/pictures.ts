import type { Lesson } from '../contract';
import { draw } from './drawing';

export const photoOf = (video: string) => `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
/** The large one, which not every video has, and a small one of the same shape. */
export const stillsOf = (video: string) => ['maxresdefault', 'mqdefault'].map((size) => `https://i.ytimg.com/vi/${video}/${size}.jpg`);

/** Every picture there is for a structure, the best first. The last one is drawn here, so there is always one. */
export function picturesOf(lesson: Lesson | null, video: string | null, first: 'photo' | 'video' = 'photo'): string[] {
  const photo = lesson?.card.image ? [lesson.card.image.url] : [];
  const still = video ? stillsOf(video) : [];
  return [...(first === 'photo' ? [...photo, ...still] : [...still, ...photo]), `data:image/svg+xml,${encodeURIComponent(draw(lesson?.card.term ?? '', []))}`];
}
