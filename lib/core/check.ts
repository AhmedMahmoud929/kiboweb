import { MAX_ANSWER, MAX_POINTS, type Heard, type NativeWay, type CardData, type Cefr, type CheckResult, type Lesson, type PracticeStep, type PromptKind } from '../contract';
import { isIn, NATIVE_INFO, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { diffWords } from './diff';
import { AppError } from './errors';
import { isFrame } from './frame';
import { mend } from './heard';
import { kindOf } from './kinds';
import { markTerm } from './mark';
import { checkSystem, tag } from './prompts';
import { Checked } from './schemas';
import { letters } from './term';
import { lower } from './lower';
import { isFormOf, tokens, usesTerm } from './words';

const WHY_MAX = 160;

const correct = (answer: string, otherWord: string | null = null): CheckResult => ({ verdict: 'correct', said: [{ t: answer, k: 'plain' }], better: answer, points: [], otherWord });

const clean = (text: string): string => {
  const answer = text.trim().normalize('NFC').replace(/\s+/g, ' ').slice(0, MAX_ANSWER);
  if (!letters(answer)) throw new AppError('bad_request', 'the answer is empty');
  return answer;
};

export async function checkAnswer(ai: Ai, card: CardData, index: number, text: string, aloud = false, signal?: AbortSignal): Promise<CheckResult> {
  const situation = card.situations[index];
  if (!situation) throw new AppError('bad_request', 'no such situation');
  const answer = clean(text);
  const model = situation.answer.replaceAll('*', '');
  // The model answer itself needs no AI.
  if (letters(answer) === letters(model)) return correct(answer);
  const kind = kindOf(situation, card);
  const task = kind === 'moment' ? tag('situation', situation.ask.target) : tag(kind, kind === 'translate' ? situation.ask.native : situation.ask.target);
  return judge(ai, card, answer, [task, tag('model_answer', model)], [model], aloud, signal, kind);
}

/** A sentence said while practising a structure. */
export async function checkPractice(ai: Ai, lesson: Lesson, step: PracticeStep, index: number, text: string, aloud = false, signal?: AbortSignal): Promise<CheckResult> {
  if (step === 'say') return checkAnswer(ai, lesson.card, index, text, aloud, signal);
  const answer = clean(text);
  const given = lesson.starts[index];
  if (given === undefined) throw new AppError('bad_request', 'no such exercise');
  if (letters(answer) === letters(given)) throw new AppError('bad_request', 'Finish the sentence first.');
  return judge(ai, lesson.card, answer, [tag('finish', given)], [given], aloud, signal);
}

/** An answer to the question after a story: no word has to be in it. */
export function checkTalk(ai: Ai, learner: Tongues & { level: Cefr }, question: string, text: string, signal?: AbortSignal): Promise<CheckResult> {
  return judge(ai, { ...learner, term: '' }, clean(text), [tag('question', question)], [question], false, signal);
}

type Judged = Tongues & { level: Cefr; term: string; meaning?: CardData['meaning'] };
/** `card.term` is empty when there is no word to use. */
async function judge(ai: Ai, card: Judged, answer: string, task: string[], sources: string[], aloud: boolean, signal?: AbortSignal, kind?: PromptKind): Promise<CheckResult> {
  const talk = !card.term;
  const content = [...(talk ? [] : [tag('word', card.term), tag('meaning', card.meaning?.target ?? '')]), ...task, tag('learner_sentence', answer)].join('\n');
  const parse = (data: unknown): Parsed<CheckResult> => {
    // A point too many is no reason to throw away a verdict.
    const parsed = parseWith(Checked, tidy(data, talk, aloud));
    if (!parsed.ok) return parsed;
    const problems = [...heardProblems(parsed.value.heard, answer, card.learning), ...pointProblems(parsed.value, mend(answer, parsed.value.heard)), ...latinProblems(parsed.value, card, [answer, parsed.value.better, ...parsed.value.heard.map((h) => h.to), card.term, ...sources])];
    return problems.length ? { ok: false, problems } : { ok: true, value: shape(answer, parsed.value, card, sources) };
  };
  const { result, data } = await ask(ai, {
    job: 'check', system: checkSystem(card.level, card, { structure: isFrame(card.term), talk, aloud, ...(kind ? { kind } : {}) }), content: [{ type: 'text', text: content }], toolName: 'check_sentence', schema: Checked, maxTokens: 1600, urgent: true, signal,
  }, parse);
  if (result.ok) return result.value;
  // A verdict with an unusable explanation is still worth showing, without the explanation.
  const parsed = parseWith(Checked, tidy(data, talk, aloud));
  if (!parsed.ok) throw new AppError('unavailable', 'the AI reply for the check was not usable', 'bad_reply');
  return shape(answer, parsed.value, card, sources);
}

/** True when the words of `phrase` are in `sentence`, whole and in that order, whatever the case and punctuation. */
export function has(sentence: string, phrase: string): boolean {
  const words = (text: string) => text.split(/\s+/).map(letters).filter(Boolean);
  const all = words(sentence);
  const wanted = words(phrase);
  return wanted.length > 0 && all.some((_, i) => wanted.every((w, j) => all[i + j] === w));
}

/** Another form of the same word is the learner's own mistake, whatever the microphone did. */
const isHeard = ({ from, to }: Heard, answer: string, learning: Tongues['learning']): boolean => has(answer, from) && letters(from) !== letters(to) && !isFormOf(from, to, learning) && !isFormOf(to, from, learning);
const heardProblems = (heard: Heard[], answer: string, learning: Tongues['learning']): string[] =>
  heard.filter((h) => !isHeard(h, answer, learning)).map(({ from, to }) => `heard: "${from}" for "${to}" does not belong there: from must be the learner's exact words, and another form of the same word is a mistake for points.`);

function pointProblems(c: Checked, answer: string): string[] {
  const problems: string[] = [];
  if (c.verdict === 'fix' && !c.points.length) problems.push('points must not be empty when the verdict is fix.');
  if (c.verdict === 'correct' && !c.usedWord && !c.otherWord) problems.push('otherWord must explain the difference when the given word was not used.');
  for (const { from, to, why } of c.points) {
    if (!has(c.better, to)) problems.push(`points: to "${to}" must be written exactly as in better.`);
    if (!has(answer, from)) problems.push(`points: from "${from}" must be the learner's exact words.`);
    if (letters(from) === letters(to)) problems.push(`points: from and to are both "${to}".`);
    if (why.length > WHY_MAX) problems.push(`points: why must be one short sentence, at most ${WHY_MAX} characters.`);
  }
  return problems;
}

/** In Arabic explanations, a Latin word that is in none of the sentences is most likely Arabic in Latin letters ("bas"). */
export function strayLatin(texts: string[], { learning, native }: Tongues, sources: string[]): string[] {
  if (NATIVE_INFO[native].script !== 'Arabic') return [];
  const known = sources.flatMap(tokens);
  const stray = texts
    .flatMap((text) => text.replaceAll('’', "'").match(/[\p{Script=Latin}']+/gu) ?? [])
    .map((w) => lower(w).replace(/^'+|'+$/g, ''))
    .filter((w) => w && !known.some((k) => k === w || isFormOf(k, w, learning) || isFormOf(w, k, learning)));
  return [...new Set(stray)];
}
function latinProblems(c: Checked, tongues: Tongues, sources: string[]): string[] {
  const stray = strayLatin([c.otherWord ?? '', ...c.points.map((p) => p.why)], tongues, sources);
  return stray.length ? [`why and otherWord must be in Arabic letters: ${stray.join(', ')} is not a word being taught.`] : [];
}

function tidy(data: unknown, talk: boolean, aloud: boolean): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const { points, heard } = data as { points?: unknown; heard?: unknown };
  return { ...data, heard: aloud && Array.isArray(heard) ? heard.slice(0, 3) : [], ...(Array.isArray(points) ? { points: points.slice(0, MAX_POINTS) } : {}), ...(talk ? { usedWord: true, otherWord: null } : {}) };
}

/** It is an extra, so one that can't be used is left out and not asked for again. */
function nativeWay({ say, note }: NativeWay, card: Judged, sources: string[]): NativeWay | null {
  const said = say.replaceAll('*', '').trim();
  // Only English forms are known well enough to say that the word is missing.
  const without = card.learning === 'en' && card.term && !isFrame(card.term) && !usesTerm(said, card.term, card.learning);
  if (!letters(said) || without || note.length > WHY_MAX || !isIn(card.native, note) || strayLatin([note], card, [said, ...sources]).length) return null;
  return { say: (card.term && markTerm(say, card.term, card.learning)) || said, note };
}

/** Makes the reply fit the page whatever it said. */
function shape(written: string, c: Checked, card: Judged, sources: string[]): CheckResult {
  const heard = c.heard.filter((h) => isHeard(h, written, card.learning));
  const answer = mend(written, heard);
  const result = judged(answer, c);
  const native = nativeWay(c.native, card, [answer, result.better, card.term, ...sources]);
  return { ...result, ...(heard.length ? { heard } : {}), ...(native ? { native } : {}) };
}
function judged(answer: string, c: Checked): CheckResult {
  // A repair that changes nothing but a comma or a capital letter is not a repair.
  if (c.verdict === 'correct' || letters(answer) === letters(c.better)) return correct(answer, c.usedWord ? null : c.otherWord);
  const points = c.points.filter((p) => has(c.better, p.to) && has(answer, p.from) && letters(p.from) !== letters(p.to));
  return { verdict: 'fix', said: diffWords(answer, c.better), better: c.better, points, otherWord: null };
}
