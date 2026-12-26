import { isIn, type Tongues } from '../languages';
import { ask, parseWith } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { lookupSystem, tag, translateSystem } from './prompts';
import { Looked, Translated } from './schemas';
import { dictionaryForm, normaliseInput } from './term';
import { wrongLanguage } from './validate';

export async function lookUp(ai: Ai, tongues: Tongues, word: string, sentence: string, signal?: AbortSignal): Promise<Looked> {
  const { result } = await ask(ai, {
    job: 'check', system: lookupSystem(tongues), content: [{ type: 'text', text: `${tag('word', word)}\n${tag('sentence', sentence)}` }], toolName: 'look_up', schema: Looked, maxTokens: 300, urgent: true, signal,
  }, (data) => {
    const looked = parseWith(Looked, data);
    if (!looked.ok) return looked;
    if (!isIn(tongues.native, looked.value.meaning)) return { ok: false, problems: [wrongLanguage('meaning', tongues)] };
    return { ok: true, value: { ...looked.value, term: dictionaryForm(looked.value.term, tongues.learning) || normaliseInput(word) } };
  });
  if (!result.ok) throw new AppError('unavailable', 'the AI reply for the word was not usable', 'bad_reply');
  return result.value;
}

/** A whole sentence in the learner's language. */
export async function translate(ai: Ai, tongues: Tongues, sentence: string, signal?: AbortSignal): Promise<string> {
  const { result } = await ask(ai, {
    job: 'check', system: translateSystem(tongues), content: [{ type: 'text', text: tag('sentence', sentence) }], toolName: 'translate', schema: Translated, maxTokens: 600, urgent: true, signal,
  }, (data) => {
    const said = parseWith(Translated, data);
    return said.ok && !isIn(tongues.native, said.value.translation) ? { ok: false as const, problems: [wrongLanguage('translation', tongues)] } : said;
  });
  if (!result.ok) throw new AppError('unavailable', 'the translation was not usable', 'bad_reply');
  return result.value.translation;
}
