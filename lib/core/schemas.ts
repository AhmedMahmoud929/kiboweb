// Shapes asked from the model.
import { z } from 'zod';
import { OFFERED } from './photos';
import { Around, CardData, CEFR, CheckPoint, Heard, Lesson, MAX_POINTS, MAX_TERM, NativeWay, Phrase, PromptKind, Situation, WORD_TOPICS, WORD_TYPES, WordFacts, Worth } from '../contract';

const Query = z.string().min(1).max(60);

export const Plan = z.object({
  known: z.boolean(),
  term: z.string().max(MAX_TERM),
  suggestion: z.string().max(MAX_TERM).nullable(),
  pos: z.string().max(30),
  gloss: z.string().max(80),
  queries: z.array(Query).max(3),
  backupQueries: z.array(Query).max(2),
});
export type Plan = z.infer<typeof Plan>;

export const Translated = z.object({ translation: z.string().min(1).max(900) });

export const TranslatedLines = z.object({ lines: z.array(z.object({ number: z.number().int(), translation: z.string().min(1).max(900) })) });

export const Queries = z.object({ queries: z.array(Query).min(3).max(5), emoji: z.array(z.string().max(16)).max(3) });

export const MomentSearches = z.object({ moments: z.array(Queries.extend({ number: z.number().int() })) });

export const Pick = z.object({ choice: z.number().int().min(0).max(OFFERED) });

/** Pictures are not asked for: they are looked for later. */
const Moment = Situation.omit({ emoji: true, image: true, kind: true });
const Moments = z.array(Moment).length(3);
const Asks = z.array(Moment.extend({ kind: PromptKind })).length(3);
export const Written = CardData.pick({ ipa: true, short: true, meaning: true, example: true, phrases: true, tip: true }).extend({ situations: Asks, phrases: z.array(z.string()).length(3), facts: WordFacts, worth: Worth });

export const Described = z.object({ words: z.array(WordFacts.extend({ number: z.number().int() })) });

export const Situations = z.object({ situations: Asks });

export const Scenes = z.object({ moments: z.array(z.object({ number: z.number().int(), emoji: z.array(z.string().max(16)).max(3) })) });

export const Checked = z.object({
  verdict: z.enum(['correct', 'fix']),
  usedWord: z.boolean(),
  points: z.array(CheckPoint).max(MAX_POINTS),
  better: z.string().min(1),
  otherWord: z.string().nullable(),
  heard: z.array(Heard).max(3),
  native: NativeWay,
});
export type Checked = z.infer<typeof Checked>;

export const Meant = z.object({
  term: z.string().min(1).max(MAX_TERM),
  meaning: z.string().min(1).max(120),
  /** Part of speech of this meaning, the same set as a saved card's facts. */
  type: z.enum(WORD_TYPES),
  /** The level at which learners usually meet this meaning, not the learner's own level. */
  cefr: z.enum(CEFR),
  topic: z.enum(WORD_TOPICS),
});
export type Meant = z.infer<typeof Meant>;
/** The verdict and the expression are last, so that the meaning can be shown before them. */
export const Looked = Meant.extend({ worth: Worth, phrase: Phrase.nullable(), structure: Around.nullable() });
export type Looked = z.infer<typeof Looked>;

/** The structures found in a text. */
export const Extracted = z.object({
  title: z.string().min(1).max(80),
  level: z.enum(CEFR),
  structures: z.array(z.object({ frame: z.string().min(3).max(120), line: z.string().min(1).max(400), gloss: z.string().min(1).max(80) })).max(8),
});
export type Extracted = z.infer<typeof Extracted>;
export const Taught = CardData.pick({ short: true, meaning: true }).extend({ situations: Moments, ...Lesson.omit({ card: true, line: true }).shape, cefr: z.enum(CEFR), worth: Worth });
/** For structures whose lessons were written before they had a level and a verdict. */
export const Judged = z.object({ structures: z.array(z.object({ number: z.number().int(), cefr: z.enum(CEFR), worth: Worth })) });

/** One chapter. `title` and `plan` count only in the first. */
export const Told = z.object({
  title: z.string().min(1).max(80),
  plan: z.string().min(1).max(1500),
  heading: z.string().min(1).max(80),
  teaser: z.string().min(1).max(200),
  paragraphs: z.array(z.string().min(1).max(1200)).min(4).max(60),
  choices: z.array(z.object({ ask: z.string().min(1).max(200), options: z.array(z.string().min(1).max(160)).length(3), right: z.number().int().min(0).max(2), why: z.string().min(1).max(240) })).length(2),
  events: z.array(z.string().min(1).max(140)).length(4),
  talk: z.string().min(1).max(200),
});
export type Told = z.infer<typeof Told>;

/** The cover of a story. The scene is put into words first: what is drawn is better for it. */
export const Drawn = z.object({ scene: z.string().min(1).max(600), svg: z.string().min(1).max(40_000) });
export type Drawn = z.infer<typeof Drawn>;

/** The questions of an episode, and its words worth learning. */
export const Quiz = z.object({
  level: z.enum(CEFR),
  choices: z.array(z.object({ ask: z.string().min(1).max(200), options: z.array(z.string().min(1).max(160)).length(3), right: z.number().int().min(0).max(2), why: z.string().min(1).max(240) })).length(3),
  events: z.array(z.string().min(1).max(160)).length(4),
  talk: z.string().min(1).max(200),
  words: z.array(z.object({ term: z.string().min(1).max(MAX_TERM), gloss: z.string().min(1).max(200), native: z.string().min(1).max(120), line: z.string().min(1).max(600) })).min(3).max(8),
});

/** Where the lines of an episode answer a question. */
export const Located = z.object({ spots: z.array(z.object({ first: z.number().int().min(1), last: z.number().int().min(1) })).min(1).max(4), explained: z.string().min(1).max(700) });
