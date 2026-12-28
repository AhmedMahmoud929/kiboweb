import type { Worth } from '../contract';
import type { Learning } from '../languages';
import { dictionaryForm, normaliseInput } from './term';

/** Keeps the other word only when it is really another one. A word worth learning needs none. */
export function tidyWorth(worth: Worth, term: string, learning: Learning): Worth {
  const other = worth.instead && worth.verdict !== 'learn' ? dictionaryForm(worth.instead, learning) : '';
  return { ...worth, instead: other && normaliseInput(other) !== normaliseInput(term) ? other : null };
}
