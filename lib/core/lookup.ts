import type { Cefr } from '../contract';
import { explainsItself, isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai, AiCall } from './deps';
import { AppError } from './errors';
import { lookupSystem, tag, translateSystem } from './prompts';
import { Looked, Meant, Translated } from './schemas';
import { dictionaryForm, normaliseInput } from './term';
import { wrongLanguage } from './validate';
import { revealsTerm } from './words';
import { tidyWorth } from './worth';

/** The question without its word: also used to get the AI ready for it. */
export const lookupCall = (tongues: Tongues, level: Cefr): AiCall =>
  ({ job: 'check', system: lookupSystem(tongues, level), content: [], toolName: 'look_up', schema: Looked, maxTokens: 600, urgent: true });

/** What an unfinished answer already tells: everything before the verdict, which comes last. */
function meantIn(text: string): unknown {
  const end = text.search(/,\s*"worth"\s*:/);
  if (end < 0) return null;
  try { return JSON.parse(`${text.slice(0, end)}}`); } catch { return null; }
}

/** `onMeant` is called once, with the meaning, when that arrives before the verdict. */
export async function lookUp(ai: Ai, tongues: Tongues, level: Cefr, word: string, sentence: string, signal?: AbortSignal, onMeant?: (meant: Meant) => void): Promise<Looked> {
  const meantOf = (data: unknown): Parsed<Meant> => {
    const meant = parseWith(Meant, data);
    if (!meant.ok) return meant;
    if (!isIn(tongues.native, meant.value.meaning)) return { ok: false, problems: [wrongLanguage('meaning', tongues)] };
    const term = dictionaryForm(meant.value.term, tongues.learning) || normaliseInput(word);
    if (explainsItself(tongues) && revealsTerm(meant.value.meaning, term, tongues.learning)) return { ok: false, problems: [`meaning must explain "${term}" without using it.`] };
    return { ok: true, value: { ...meant.value, term } };
  };
  let told = !onMeant;
  const onText = (text: string) => {
    const data = told ? null : meantIn(text);
    if (!data) return;
    told = true;
    const meant = meantOf(data);
    if (meant.ok) onMeant?.(meant.value);
  };
  const { result } = await ask(ai, { ...lookupCall(tongues, level), content: [{ type: 'text', text: `${tag('word', word)}\n${tag('sentence', sentence)}` }], signal, onText }, (data): Parsed<Looked> => {
    const looked = parseWith(Looked, data);
    if (!looked.ok) return looked;
    const { worth } = looked.value;
    const meant = meantOf(data);
    if (!meant.ok) return meant;
    if (!isIn(tongues.native, worth.why)) return { ok: false, problems: [wrongLanguage('worth.why', tongues)] };
    return { ok: true, value: { ...meant.value, worth: tidyWorth(worth, meant.value.term, tongues.learning) } };
  });
  if (!result.ok) throw new AppError('unavailable', 'the AI reply for the word was not usable', 'bad_reply');
  return result.value;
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
