import type { SourceId, Topic } from '@/lib/contract';

export const SOURCE_NAMES: Record<SourceId, string> = { bbc: 'BBC 6 Minute English', teded: 'TED-Ed' };
export const TOPIC_NAMES: Record<Topic, string> = {
  language: 'Language', mind: 'Mind', health: 'Health', food: 'Food', nature: 'Nature', science: 'Science', tech: 'Technology',
  money: 'Work and money', people: 'People', history: 'History', arts: 'Art and stories', riddles: 'Riddles',
};
/** 6:22 */
export const clockTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
