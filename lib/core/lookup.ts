import type { Cefr, Worth } from '../contract';
import { explainsItself, isIn, type Learning, type Tongues } from '../languages';
import { ask, parseWith } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { lookupSystem, tag, translateSystem } from './prompts';
import { Looked, Translated } from './schemas';
import { dictionaryForm, normaliseInput } from './term';
import { wrongLanguage } from './validate';
import { revealsTerm } from './words';

export async function lookUp(ai: Ai, tongues: Tongues, level: Cefr, word: string, sentence: string, signal?: AbortSignal): Promise<Looked> {
  const { result } = await ask(ai, {
    job: 'check', system: lookupSystem(tongues, level), content: [{ type: 'text', text: `${tag('word', word)}\n${tag('sentence', sentence)}` }], toolName: 'look_up', schema: Looked, maxTokens: 600, urgent: true, signal,
  }, (data) => {
    const looked = parseWith(Looked, data);
    if (!looked.ok) return looked;
    if (!isIn(tongues.native, looked.value.meaning)) return { ok: false, problems: [wrongLanguage('meaning', tongues)] };
    const { worth } = looked.value;
    if (!isIn(tongues.native, worth.why)) return { ok: false, problems: [wrongLanguage('worth.why', tongues)] };
    const term = dictionaryForm(looked.value.term, tongues.learning) || normaliseInput(word);
    if (explainsItself(tongues) && revealsTerm(looked.value.meaning, term, tongues.learning)) return { ok: false, problems: [`meaning must explain "${term}" without using it.`] };
    return { ok: true, value: { ...looked.value, term, worth: { ...worth, instead: otherWord(worth, term, tongues.learning) } } };
  });
  if (!result.ok) throw new AppError('unavailable', 'the AI reply for the word was not usable', 'bad_reply');
  return result.value;
}

/** What to say instead, when that is really another word. A word worth learning needs none. */
function otherWord({ verdict, instead }: Worth, term: string, learning: Learning): string | null {
  const other = instead && verdict !== 'learn' ? dictionaryForm(instead, learning) : '';
  return other && normaliseInput(other) !== normaliseInput(term) ? other : null;
}

/** A whole sentence in the language that explains: when that is the learned one, the same in easier words. */
export async function translate(ai: Ai, tongues: Tongues, level: Cefr, sentence: string, signal?: AbortSignal): Promise<string> {
  const { result } = await ask(ai, {
    job: 'check', system: translateSystem(tongues, level), content: [{ type: 'text', text: tag('sentence', sentence) }], toolName: 'translate', schema: Translated, maxTokens: 600, urgent: true, signal,
  }, (data) => {
    const said = parseWith(Translated, data);
    return said.ok && !isIn(tongues.native, said.value.translation) ? { ok: false as const, problems: [wrongLanguage('translation', tongues)] } : said;
  });
  if (!result.ok) throw new AppError('unavailable', 'the translation was not usable', 'bad_reply');
  return result.value.translation;
}
