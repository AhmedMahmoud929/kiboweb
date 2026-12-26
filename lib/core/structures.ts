import { CardData, Lesson, type Cefr } from '../contract';
import { isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { frameKey, isFrame, markFrame, marksFrame } from './frame';
import { extractSystem, tag, teachSystem } from './prompts';
import { Extracted, Taught } from './schemas';
import { letters } from './term';
import { cardProblems, mirrored, wrongLanguage } from './validate';

export interface FoundStructure { frame: string; line: string; gloss: string }
export interface FoundText { title: string; level: Cefr; structures: FoundStructure[]; known: string[] }

const tidy = (frame: string) => frame.trim().replace(/\s+/g, ' ').replace(/[.…]+$/, '').trim();

/** Finds the structures of a text. `has` are the frames the learner was taught before. */
export async function findStructures(ai: Ai, { text, has, level, learning }: { text: string; has: string[]; level: Cefr } & Pick<Tongues, 'learning'>): Promise<FoundText> {
  const said = letters(text);
  const problemOf = ({ frame, line }: FoundStructure): string | null =>
    !isFrame(frame) || !frameKey(frame) || !/^[^[\]]*(\[[^[\]]+\][^[\]]*)+$/.test(frame) ? `frame "${frame}" needs fixed words and at least one [slot].`
      : !said.includes(letters(line)) ? `line "${line}" must be copied word for word from the text.` : null;
  const parse = (data: unknown): Parsed<Extracted> => {
    const parsed = parseWith(Extracted, data);
    if (!parsed.ok) return parsed;
    const problems = parsed.value.structures.map(problemOf).filter((p) => p !== null);
    return problems.length ? { ok: false, problems } : parsed;
  };
  const content = [...(has.length ? [tag('already_has', has.join('\n'))] : []), tag('text', text)].join('\n');
  const { result, data } = await ask(ai, { job: 'write', system: extractSystem(level, learning), content: [{ type: 'text', text: content }], toolName: 'find_structures', schema: Extracted, maxTokens: 3000 }, parse);
  // After two tries the good ones are kept.
  const reply = result.ok ? result : parseWith(Extracted, data);
  if (!reply.ok) throw new AppError('unavailable', 'the AI reply for the text was not usable', 'bad_reply');
  const mine = new Map(has.map((frame) => [frameKey(frame), frame]));
  const known: string[] = [];
  const structures: FoundStructure[] = [];
  for (const found of reply.value.structures) {
    if (problemOf(found)) continue;
    const frame = tidy(found.frame);
    const key = frameKey(frame);
    const old = mine.get(key);
    if (old) known.push(old);
    else structures.push({ ...found, frame });
    mine.set(key, frame);
  }
  if (!structures.length && !known.length && reply.value.structures.length) throw new AppError('unavailable', 'no structure of the reply was usable', 'bad_reply');
  return { title: reply.value.title, level: reply.value.level, structures, known: [...new Set(known)] };
}

/** Writes the lesson of one structure, with the card it can become. */
export async function writeLesson(ai: Ai, { frame, line, gloss, level, learning, native }: FoundStructure & { level: Cefr } & Tongues): Promise<Lesson> {
  const parse = (data: unknown): Parsed<Lesson> => {
    const taught = parseWith(Taught, data);
    if (!taught.ok) return taught;
    const { short, meaning, situations, ...rest } = mirrored({ learning, native }, taught.value);
    const card: CardData = { learning, native, term: frame, ipa: '', pos: 'structure', gloss, level, short, meaning, example: rest.examples[0] ?? '', phrases: [], tip: rest.how, situations, image: null, queries: [] };
    const problems = cardProblems(card);
    rest.examples.forEach((e, i) => i > 0 && !marksFrame(e, frame, learning) && problems.push(`examples[${i}] must mark the fixed words of "${frame}" between asterisks.`));
    for (const [name, text] of [['when', rest.when], ['how', rest.how]] as const) if (!isIn(native, text)) problems.push(wrongLanguage(name, { learning, native }));
    if (rest.trap && letters(rest.trap.wrong) === letters(rest.trap.right)) problems.push('trap.wrong and trap.right are the same sentence.');
    if (problems.length) return { ok: false, problems };
    const starts = rest.starts.map((s) => s.replaceAll('*', '').replace(/\[[^\]]*\]/g, '').replace(/[\s.…]+$/, ''));
    return parseWith(Lesson, { ...rest, starts, card, line: markFrame(line, frame, learning) ?? line });
  };
  const content = [tag('structure', frame), tag('does', gloss), tag('found_in', line)].join('\n');
  const { result } = await ask(ai, { job: 'write', system: teachSystem(level, { learning, native }), content: [{ type: 'text', text: content }], toolName: 'teach_structure', schema: Taught, maxTokens: 5000 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the lesson stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}
