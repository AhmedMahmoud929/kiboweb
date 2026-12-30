import type { Around, Cefr, Phrase } from '../contract';
import { explainsItself, isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai, AiCall } from './deps';
import { AppError } from './errors';
import { frameKey, isFrame } from './frame';
import { lookupSystem, tag, translateLinesSystem, translateSystem } from './prompts';
import { Looked, Meant, Translated, TranslatedLines } from './schemas';
import { dictionaryForm, normaliseInput } from './term';
import { wrongLanguage } from './validate';
import { revealsTerm } from './words';
import { tidyWorth } from './worth';

/** The question without its word: also used to get the AI ready for it. */
export const lookupCall = (tongues: Tongues, level: Cefr): AiCall =>
  ({ job: 'check', system: lookupSystem(tongues, level), content: [], toolName: 'look_up', schema: Looked, maxTokens: 800, urgent: true });

/** What an unfinished answer already tells: everything before the verdict, which comes last. */
function meantIn(text: string): unknown {
  const end = text.search(/,\s*"worth"\s*:/);
  if (end < 0) return null;
  try { return JSON.parse(`${text.slice(0, end)}}`); } catch { return null; }
}

/** An extra that is not usable is left out: it is no reason to ask again and make the learner wait. */
function tidyPhrase(phrase: Phrase | null, term: string, tongues: Tongues): Phrase | null {
  if (!phrase || isFrame(phrase.term) || !isIn(tongues.native, phrase.meaning)) return null;
  const whole = dictionaryForm(phrase.term, tongues.learning);
  return /\s/.test(whole) && normaliseInput(whole) !== normaliseInput(term) ? { term: whole, meaning: phrase.meaning } : null;
}

function tidyAround(around: Around | null, tongues: Tongues): Around | null {
  const frame = around?.frame.trim().replace(/\s+/g, ' ').replace(/[.…]+$/, '').trim() ?? '';
  const whole = /^[^[\]]*(\[[^[\]]+\][^[\]]*)+$/.test(frame) && frameKey(frame);
  return around && whole && isIn(tongues.native, around.meaning) ? { ...around, frame } : null;
}

/** `word` is one tapped word or several selected ones. `onMeant` is called once, with the meaning, when that arrives before the verdict. */
export async function lookUp(ai: Ai, tongues: Tongues, level: Cefr, word: string, sentence: string, signal?: AbortSignal, onMeant?: (meant: Meant) => void, /** What was said before the sentence. */ before = ''): Promise<Looked> {
  // One tapped word never has a space in it.
  const selected = /\s/.test(word.trim());
  const meantOf = (data: unknown): Parsed<Meant> => {
    const meant = parseWith(Meant, data);
    if (!meant.ok) return meant;
    if (!isIn(tongues.native, meant.value.meaning)) return { ok: false, problems: [wrongLanguage('meaning', tongues)] };
    if (isFrame(meant.value.term)) return { ok: false, problems: ['term must have no brackets.'] };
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
  const { result } = await ask(ai, { ...lookupCall(tongues, level), content: [{ type: 'text', text: `${tag(selected ? 'selection' : 'word', word)}\n${before ? `${tag('before', before)}\n` : ''}${tag('sentence', sentence)}` }], signal, onText }, (data): Parsed<Looked> => {
    const looked = parseWith(Looked, data);
    if (!looked.ok) return looked;
    const { worth, phrase, structure } = looked.value;
    const meant = meantOf(data);
    if (!meant.ok) return meant;
    if (!isIn(tongues.native, worth.why)) return { ok: false, problems: [wrongLanguage('worth.why', tongues)] };
    return { ok: true, value: { ...meant.value, worth: tidyWorth(worth, meant.value.term, tongues.learning), phrase: selected ? null : tidyPhrase(phrase, meant.value.term, tongues), structure: selected ? null : tidyAround(structure, tongues) } };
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

/** Lines that follow each other, each with its own translation, in the same order. */
export async function translateLines(ai: Ai, tongues: Tongues, level: Cefr, lines: string[], signal?: AbortSignal): Promise<string[]> {
  const { result } = await ask(ai, {
    job: 'check', system: translateLinesSystem(tongues, level), content: [{ type: 'text', text: tag('lines', lines.map((line, i) => `${i + 1}. ${line}`).join('\n')) }], toolName: 'translate_lines', schema: TranslatedLines, maxTokens: 6000, urgent: true, signal,
  }, (data): Parsed<string[]> => {
    const said = parseWith(TranslatedLines, data);
    if (!said.ok) return said;
    const by = new Map(said.value.lines.map((l) => [l.number, l.translation.trim()]));
    const missing = lines.flatMap((_, i) => (by.get(i + 1) ? [] : [i + 1]));
    if (missing.length) return { ok: false, problems: [`lines: the translation of ${missing.join(', ')} is missing.`] };
    const all = lines.map((_, i) => by.get(i + 1)!);
    // One line may be only a name, so they are judged together.
    return isIn(tongues.native, all.join(' ')) ? { ok: true, value: all } : { ok: false, problems: [wrongLanguage('translation', tongues)] };
  });
  if (!result.ok) throw new AppError('unavailable', 'the translation was not usable', 'bad_reply');
  return result.value;
}
