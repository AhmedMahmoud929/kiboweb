// How speaking and writing is named on the pages.
import type { SlipKind, TalkCard, TalkKind } from '@/lib/contract';
import { wordsOf } from '@/lib/core/talk-sizes';
import type { IconName } from '../icon';

export const KIND: Record<TalkKind, { icon: IconName; name: string; start: string; again: string }> = {
  chat: { icon: 'speaking', name: 'Conversation', start: 'Start talking', again: 'Play it again' },
  tell: { icon: 'mic', name: 'Talk alone', start: 'Start', again: 'Say it again' },
  write: { icon: 'edit', name: 'Writing', start: 'Start writing', again: 'Edit once more' },
};
export const HABIT: Record<SlipKind, string> = {
  tense: 'Tenses', 'verb form': 'Verb forms', article: 'Articles', preposition: 'Prepositions', 'word order': 'Word order', 'word choice': 'Choosing the word',
  'missing word': 'Missing words', plural: 'Plurals', pronoun: 'Pronouns', other: 'Other',
};
export const clockOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/** What it is and how much of it there is. */
export const sizeOf = ({ kind, level, place }: Pick<TalkCard, 'kind' | 'level' | 'place'>) => (!place ? KIND[kind].name : { chat: 'Conversation, about 5 min', tell: 'Talk alone, 3 short tries', write: `Writing, about ${wordsOf(level)} words` }[kind]);
