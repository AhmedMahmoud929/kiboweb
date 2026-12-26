import type { CheckResult, Rating } from '../contract';
import type { HintStep } from './hints';

/**
 * The way to grade a card that is offered first. FSRS reads "hard" as remembered and waits longer each time,
 * so a word that came back only after its first letters counts as forgotten.
 */
export function suggestRating(result: CheckResult | null, hints: readonly HintStep[]): Rating {
  if (hints.includes('letters')) return 'again';
  // Right, but the word itself was not remembered.
  if (!result || result.otherWord || hints.includes('start') || result.points.length === 2) return 'hard';
  // With its meaning read, it was found but not at once.
  return result.verdict === 'fix' || hints.includes('meaning') ? 'good' : 'easy';
}
