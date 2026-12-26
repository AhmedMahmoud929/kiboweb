import type { Activity, Counted } from '@/lib/contract';
import type { IconName } from '../icon';

/** Study outside the app, with the usual time of each kind. */
export const LOGS: { kind: Activity; name: string; minutes: number; ask: string }[] = [
  { kind: 'watching', name: 'Watching', minutes: 30, ask: 'How long did you watch?' },
  { kind: 'reading', name: 'Reading', minutes: 20, ask: 'How long did you read?' },
  { kind: 'lesson', name: 'Lesson', minutes: 60, ask: 'How long was the lesson?' },
  { kind: 'speaking', name: 'Speaking', minutes: 15, ask: 'How long did you speak?' },
];
export const KIND: Record<Activity | Counted, { name: string; icon: IconName }> = {
  site: { name: 'Cards', icon: 'cards' }, library: { name: 'Library', icon: 'play' }, watching: { name: 'Watching', icon: 'watching' }, reading: { name: 'Reading', icon: 'reading' }, lesson: { name: 'Lesson', icon: 'lesson' }, speaking: { name: 'Speaking', icon: 'speaking' },
};
/** The longest entry, in minutes. */
export const LONGEST = 720;
