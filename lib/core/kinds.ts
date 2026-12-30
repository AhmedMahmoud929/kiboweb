import type { CardData, PromptKind, Situation } from '../contract';
import { explainsItself, type Tongues } from '../languages';

/** What a card asks for here. In one language there is nothing to translate: such a sentence is then told as a moment. */
export const kindOf = ({ kind }: Pick<Situation, 'kind'>, tongues: Tongues): PromptKind => (kind === 'translate' && explainsItself(tongues) ? 'moment' : (kind ?? 'moment'));

/**
 * Whether one of three new questions is a sentence to translate: for three cards of four, so that about one question in four is.
 * More of it would teach to think in the own language first. `round` counts the times the questions of a card were written.
 */
export function translates(term: string, tongues: Tongues, round = 0): boolean {
  if (explainsItself(tongues)) return false;
  return ([...term].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0) + round) % 4 !== 0;
}

/** The same word in different kinds is what keeps it from being tied to one of them. */
export function kindProblems({ situations, ...tongues }: Pick<CardData, 'situations' | 'learning' | 'native'>): string[] {
  const kinds = situations.map((s) => s.kind);
  const translated = kinds.filter((k) => k === 'translate').length;
  return [
    ...(new Set(kinds).size < 2 ? ['situations must have at least two different kinds.'] : []),
    ...(translated > (explainsItself(tongues) ? 0 : 1) ? [`situations: ${explainsItself(tongues) ? 'none' : 'only one'} of them can be "translate".`] : []),
  ];
}
