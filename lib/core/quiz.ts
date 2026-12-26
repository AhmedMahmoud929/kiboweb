import type { Cefr, EpisodeQuiz } from '../contract';
import { isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { placesOf } from './episodes';
import { AppError } from './errors';
import { quizSystem, tag } from './prompts';
import { Quiz } from './schemas';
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
