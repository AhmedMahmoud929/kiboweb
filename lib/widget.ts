// What the desktop widget shows. The program that shows it is in widget/.
import type { app } from './app';
import type { CardImage, CardRow } from './contract';
import { endOfDay } from './days';
import type { Goals, TaskNow } from './game-store';
import type { Native, Tongues } from './languages';

/** A word to remember between reviews. It is never graded. */
export interface WidgetWord extends Tongues { id: string; term: string; ipa: string; meaning: string; /** The language the meaning is written in. */ meaningIn: Native; image: Pick<CardImage, 'url' | 'alt'> | null }
export interface WidgetNow {
  streak: { count: number; frozen: boolean };
  /** What today has so far, for the streak. */
  today: Goals['today'];
  tasks: TaskNow[];
  due: number; minutes: number; total: number;
  words: WidgetWord[];
}

const WORDS = 12;

/** The words forgotten most often come first. One that is due today is left for its review, where seeing it before would make the grade too good; only when nothing else is there does it count. */
export function wordsToRemember(cards: CardRow[], now: number): WidgetWord[] {
  const usable = cards.filter((c) => c.status === 'active' && !c.paused && c.data && !c.data.term.includes('['));
  const met = usable.filter((c) => c.reps > 0 && c.due > endOfDay(now));
  const hard = (c: CardRow) => (c.strength === 'known' ? 1 : 0);
  return (met.length ? met : usable).toSorted((a, b) => hard(a) - hard(b) || b.lapses - a.lapses || a.due - b.due).slice(0, WORDS).flatMap(({ id, data }) => data ? [{
    id, term: data.term, ipa: data.ipa, meaning: data.short.native, meaningIn: data.native, learning: data.learning, native: data.native,
    image: data.image && { url: data.image.url, alt: data.image.alt },
  }] : []);
}

/** Null before the setup is done. */
export function widgetNow({ store }: ReturnType<typeof app>, now = Date.now()): WidgetNow | null {
  if (store.setup() !== 'done') return null;
  const { count, frozen } = store.game.streak();
  const { today, tasks } = store.game.goals();
  const { due, minutes, total } = store.counts();
  return { streak: { count, frozen: frozen > 0 }, today, tasks, due, minutes, total, words: wordsToRemember(store.words(), now) };
}
