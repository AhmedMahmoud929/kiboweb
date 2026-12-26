import { CEFR, WORD_TOPICS, WORD_TYPES, type WordFacts } from '@/lib/contract';

/** What My words can be filtered by, and what Progress counts. */
export type By = 'cefr' | 'type' | 'topic';
export const BY: { by: By; label: string; any: string; all: readonly string[] }[] = [
  { by: 'cefr', label: 'Level', any: 'Any level', all: CEFR },
  { by: 'type', label: 'Type', any: 'Any type', all: WORD_TYPES },
  { by: 'topic', label: 'Topic', any: 'Any topic', all: WORD_TOPICS },
];
export type FactFilter = Partial<Record<By, string>>;
/** "phrasal verb" is shown as "Phrasal verb". */
export const factName = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
export const fits = (facts: WordFacts | null, filter: FactFilter) => BY.every(({ by }) => !filter[by] || facts?.[by] === filter[by]);
/** The values that are used, with how many words have each: levels in their order, the others by count. */
export function countBy(all: WordFacts[], by: By): { value: string; count: number }[] {
  const found = BY.find((b) => b.by === by)?.all ?? [];
  const counted = found.map((value) => ({ value, count: all.filter((f) => f[by] === value).length })).filter((c) => c.count);
  return by === 'cefr' ? counted : counted.sort((a, b) => b.count - a.count);
}
