import type { CardData, Situation } from '../contract';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { isFrame } from './frame';
import { kindProblems, translates } from './kinds';
import { situationsSystem, tag } from './prompts';
import { Situations } from './schemas';
import { letters } from './term';
import { cardProblems, mirrored } from './validate';

/** Three new questions for the same word and meaning. `past` are the ones the card had before its present ones. */
export async function newSituations(ai: Ai, card: CardData, past: Situation[]): Promise<Situation[]> {
  const old = [...past, ...card.situations];
  const used = new Set(old.flatMap((s) => [letters(s.ask.target), letters(s.answer)]));
  const parse = (data: unknown): Parsed<Situation[]> => {
    const parsed = parseWith(Situations, data);
    if (!parsed.ok) return parsed;
    const { situations } = mirrored(card, parsed.value);
    const problems = cardProblems({ ...card, situations }).filter((p) => p.startsWith('situations'));
    problems.push(...kindProblems({ ...card, situations }));
    situations.forEach((s, i) => { if (used.has(letters(s.ask.target)) || used.has(letters(s.answer))) problems.push(`situations[${i}] is one of the old situations.`); });
    return problems.length ? { ok: false, problems } : { ok: true, value: situations };
  };
  const content = [tag('word', card.term), tag('meaning', card.gloss), tag('explained', card.meaning.target), ...(card.facts ? [tag('register', card.facts.register)] : []), tag('old_situations', old.map((s) => `${s.ask.target} ${s.answer.replaceAll('*', '')}`).join('\n'))].join('\n');
  const { result } = await ask(ai, { job: 'write', system: situationsSystem(card.level, card, isFrame(card.term), translates(card.term, card, Math.ceil(old.length / 3))), content: [{ type: 'text', text: content }], toolName: 'new_situations', schema: Situations, maxTokens: 3000 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the new situations stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}
