import type { Learning } from '../languages';

/** Here "to" belongs to the expression and is not the "to" of a verb. */
const OWN_TO = /^to (?:be (?:honest|fair|frank|clear|sure|precise|exact)|(?:begin|start) with|say the least|date|a|an|the|my|some|no)(?=$|[\s,])/;

/** The alias key for what a learner typed: "To pull (sth) UP." and "pull up" are the same lookup. */
export function normaliseInput(text: string): string {
  const flat = text
    .normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/\([^()]*\)/g, ' ')
    .replace(/(^|\s)(sth|sb)(\s*\/\s*(sth|sb))*(?=$|[\s.,!?;:])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.,!?;:]+$/, '');
  return OWN_TO.test(flat) ? flat : flat.replace(/^to (?=\S)/, '');
}

/** A verb is shown as "to overturn". Other types stay as stored. A term that already starts with "to " is left alone. */
export function headword(term: string, type: string | null | undefined, learning: Learning): string {
  if (learning !== 'en' || !type) return term;
  const kind = type.toLowerCase();
  if (kind !== 'verb' && kind !== 'phrasal verb' && !/^verb\b/.test(kind)) return term;
  return /^to\s/i.test(term) ? term : `to ${term}`;
}

/** The word as its card shows it. German nouns keep their capital letter. */
export function dictionaryForm(text: string, learning: Learning): string {
  const key = normaliseInput(text);
  // A phrase can have the word "I" in it.
  if (learning === 'en') return key.replace(/(?<=^|\s)i(?=$|[\s'])/g, 'I');
  const at = learning === 'de' ? text.toLowerCase().indexOf(key) : -1;
  return at < 0 ? key : text.slice(at, at + key.length);
}

/** Letters and digits only, for comparing sentences that differ in case, punctuation or spacing. */
export function letters(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
