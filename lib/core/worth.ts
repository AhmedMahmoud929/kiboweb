import type { Worth } from '../contract';
import type { Learning } from '../languages';
import { frameKey, isFrame } from './frame';
import { dictionaryForm, normaliseInput } from './term';

/** Keeps the other word only when it is really another one. A word worth learning needs none. */
export function tidyWorth(worth: Worth, term: string, learning: Learning): Worth {
  const other = worth.instead && worth.verdict !== 'learn' ? dictionaryForm(worth.instead, learning) : '';
  return { ...worth, instead: other && normaliseInput(other) !== normaliseInput(term) ? other : null };
}
/** The same for a structure, which only another structure can replace. */
export function tidyFrameWorth(worth: Worth, frame: string): Worth {
  const other = worth.verdict === 'learn' ? null : worth.instead?.trim();
  return { ...worth, instead: other && isFrame(other) && frameKey(other) && frameKey(other) !== frameKey(frame) ? other : null };
}
