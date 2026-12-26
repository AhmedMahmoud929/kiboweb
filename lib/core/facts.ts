import type { CardData, WordFacts } from '../contract';
import type { Learning } from '../languages';
import { ask, parseWith } from './ask';
import type { Ai } from './deps';
import { factsSystem, tag } from './prompts';
import { Described } from './schemas';

/** The facts of a few words in one call, by their place in the list. A word that was left out is missing. */
export async function describe(ai: Ai, learning: Learning, words: Pick<CardData, 'term' | 'gloss' | 'pos'>[]): Promise<Map<number, WordFacts>> {
  const text = tag('words', words.map((w, i) => `${i + 1}. ${w.term} (${w.pos}): ${w.gloss}`).join('\n'));
  const { result } = await ask(ai, { job: 'write', system: factsSystem(learning), content: [{ type: 'text', text }], toolName: 'describe_words', schema: Described, maxTokens: 4000 }, (data) => parseWith(Described, data));
  return new Map(result.ok ? result.value.words.filter((w) => w.number >= 1 && w.number <= words.length).map(({ number, ...facts }) => [number - 1, facts]) : []);
}
