// How the goals are said.
import { count, duration, hours } from '@/lib/client/format';
import type { Measure, Task, TaskKind } from '@/lib/core/goals';
import { DAY_NEEDS } from '@/lib/core/streak';
import type { Goals } from '@/lib/game-store';
import type { IconName } from '../icon';

/** `name` is what it is called while it is being chosen, `unit` stands after its number there. */
export const TASK: Record<TaskKind, { icon: IconName; text: (n: number) => string; href?: string; name: string; unit?: string }> = {
  minutes: { icon: 'clock', text: (n) => `Study ${duration(n)}`, name: 'Study time', unit: 'min' },
  episode: { icon: 'watching', text: (n) => `Finish ${n === 1 ? 'an episode' : `${n} episodes`}`, href: '/library', name: 'Library episodes' },
  reviews: { icon: 'retry', text: (n) => `Review ${count(n, 'word')}`, href: '/review', name: 'Reviews' },
  clean: { icon: 'check', text: (n) => `Get ${count(n, 'answer')} right without a fix`, href: '/review', name: 'Answers without a fix' },
  aloud: { icon: 'mic', text: (n) => `Say ${count(n, 'answer')} aloud`, href: '/review', name: 'Answers said aloud' },
  sentences: { icon: 'blocks', text: (n) => `Use a structure in ${count(n, 'sentence')} of your own`, href: '/structures', name: 'Sentences with a structure' },
  story: { icon: 'reading', text: (n) => `Read ${n === 1 ? 'a chapter' : `${n} chapters`} of your story`, href: '/stories', name: 'Story chapters' },
  talk: { icon: 'speaking', text: (n) => `Finish ${n === 1 ? 'a conversation or a text' : `${n} conversations or texts`}`, href: '/talk', name: 'Conversations and texts' },
  words: { icon: 'plus', text: (n) => `Add ${count(n, 'word')}`, href: '/add', name: 'New words' },
  verbs: { icon: 'plus', text: (n) => `Add ${count(n, 'verb')}`, href: '/add', name: 'New verbs' },
  focus: { icon: 'clock', text: (n) => `Study ${n} minutes without a stop`, name: 'Study without a stop', unit: 'min' },
};
export const isDone = (t: Task & { now: number }) => t.now >= t.target;

/** What a badge is given for. */
export const FOR: Record<Measure, (n: number) => string> = {
  streak: (n) => `${n}-day streak`,
  hours: (n) => `${count(n, 'hour')} of study`,
  words: (n) => `${n} words added`,
  reviews: (n) => `${n} reviews`,
  aloud: (n) => `${n} answers said aloud`,
  owned: (n) => (n === 1 ? 'Your first structure owned' : `${n} structures owned`),
  chapters: (n) => (n === 1 ? 'Your first chapter read' : `${n} chapters read`),
  focus: (n) => `${n} minutes without a stop`,
  full: (n) => (n === 1 ? 'All goals of one day' : `All goals of the day on ${n} days`),
  episodes: (n) => (n === 1 ? 'Your first episode finished' : `${n} episodes finished`),
  shadowed: (n) => `${n} sentences shadowed`,
  known: (n) => `${n} words remembered for weeks`,
  clean: (n) => `${n} answers right without a fix`,
};
/** What the badges of one kind are about. */
export const KIND: Record<Measure, string> = {
  streak: 'Streak', hours: 'Hours', words: 'Words', reviews: 'Reviews', aloud: 'Speaking', owned: 'Structures', chapters: 'Stories', focus: 'Focus', full: 'Daily goals',
  episodes: 'Library', shadowed: 'Shadowing', known: 'Memory', clean: 'Right the first time',
};
const UNIT: Record<Measure, [one: string, many?: string]> = {
  streak: ['day'], hours: ['hour'], words: ['word'], reviews: ['review'], aloud: ['answer'], owned: ['structure'], chapters: ['chapter'], focus: ['minute'], full: ['day'],
  episodes: ['episode'], shadowed: ['sentence'], known: ['word'], clean: ['answer'],
};
export function leftFor(of: Measure, left: number): string {
  if (of === 'hours') return `${hours(Math.ceil(left * 10) / 10)} hours left`;
  return `${count(Math.ceil(left), ...UNIT[of])} left`;
}

/** "3 more reviews or 6 minutes" */
export function leftToday({ reviews, minutes, needs }: Goals['today']): string {
  const more = Math.max(1, DAY_NEEDS.reviews - reviews);
  return `${count(more, reviews ? 'more review' : 'review')} or ${count(Math.max(1, needs - minutes), 'minute')}`;
}
