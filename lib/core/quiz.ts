import type { Cefr, EpisodeQuiz, Whereabouts } from '../contract';
import { isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Cue } from './cues';
import type { Ai } from './deps';
import { placesOf } from './episodes';
import { AppError } from './errors';
import { MOST_LINES, quizSystem, tag, whereSystem } from './prompts';
import { Located, Quiz } from './schemas';
import { letters } from './term';
import { wrongLanguage } from './validate';

const FEWEST = 3;
/** Ten minutes of talking are enough to ask about, and a long talk costs a lot to read. */
const READ = 14_000;
const KNOWN = 150;

export async function writeQuiz(ai: Ai, { said, known, level, ...tongues }: Tongues & { said: string; known: string[]; level: Cefr }): Promise<EpisodeQuiz> {
  const text = said.slice(0, READ);
  const flat = letters(text);
  const parse = (data: unknown): Parsed<EpisodeQuiz> => {
    const parsed = parseWith(Quiz, data);
    if (!parsed.ok) return parsed;
    const quiz = parsed.value;
    const problems: string[] = [];
    quiz.choices.forEach((c, i) => {
      if (!isIn(tongues.native, c.why)) problems.push(wrongLanguage(`choices[${i}].why`, tongues));
      if (new Set(c.options.map(letters)).size < 3) problems.push(`choices[${i}] has two options that say the same.`);
    });
    if (new Set(quiz.events.map(letters)).size < 4) problems.push('events must be 4 different things.');
    // A word is only taught with the sentence it was really said in.
    const words = quiz.words.filter((w) => isIn(tongues.native, w.native) && flat.includes(letters(w.line)) && placesOf(w.line, w.term, tongues.learning).length > 0);
    if (words.length < FEWEST) problems.push(`only ${words.length} of the words are right: each needs a line copied word for word from the transcript, with the term in it, and native in the learner's language.`);
    return problems.length ? { ok: false, problems } : { ok: true, value: { ...quiz, words } };
  };
  const content = [...(known.length ? [tag('known', known.slice(0, KNOWN).join('\n'))] : []), tag('transcript', text)].join('\n');
  const { result } = await ask(ai, { job: 'write', system: quizSystem(level, tongues), content: [{ type: 'text', text: content }], toolName: 'write_quiz', schema: Quiz, maxTokens: 3500 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the questions stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}

/** The lines the questions were made from. */
function readLines(lines: Cue[]): Cue[] {
  let read = 0;
  return lines.filter((l) => (read += l.text.length + 1) <= READ);
}

/** Finds the lines in which each of `answers` is said, and explains them. */
export async function findAnswer(ai: Ai, { lines, question, answers, level, ...tongues }: Tongues & { lines: Cue[]; question: string; answers: string[]; level: Cefr }, signal?: AbortSignal): Promise<Whereabouts> {
  const read = readLines(lines);
  const numbered = (list: string[]) => list.map((text, i) => `${i + 1}. ${text}`).join('\n');
  const parse = (data: unknown): Parsed<Whereabouts> => {
    const parsed = parseWith(Located, data);
    if (!parsed.ok) return parsed;
    const { spots, explained } = parsed.value;
    const problems: string[] = [];
    if (spots.length !== answers.length) problems.push(`spots must have ${answers.length}, one for each answer.`);
    spots.forEach(({ first, last }, i) => {
      if (first > last || last > read.length) problems.push(`spots[${i}] is not in the lines, which go from 1 to ${read.length}.`);
      else if (last - first >= MOST_LINES) problems.push(`spots[${i}] has more than ${MOST_LINES} lines.`);
    });
    if (!isIn(tongues.native, explained)) problems.push(wrongLanguage('explained', tongues));
    return problems.length ? { ok: false, problems } : { ok: true, value: { spots: spots.map(({ first, last }) => ({ first: first - 1, last: last - 1 })), explained } };
  };
  const content = [tag('lines', numbered(read.map((l) => l.text))), tag('question', question), tag('answers', numbered(answers))].join('\n');
  const { result } = await ask(ai, { job: 'check', system: whereSystem(tongues, level), content: [{ type: 'text', text: content }], toolName: 'find_answer', schema: Located, maxTokens: 900, urgent: true, signal }, parse);
  if (!result.ok) throw new AppError('unavailable', `the place of the answer stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}
