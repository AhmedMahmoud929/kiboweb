// Shapes asked from the model.
import { z } from 'zod';
import { OFFERED } from './photos';
import { CardData, CEFR, CheckPoint, Lesson, MAX_POINTS, MAX_TERM, WordFacts } from '../contract';

const Query = z.string().min(1).max(60);

export const Plan = z.object({
  known: z.boolean(),
  term: z.string().max(60),
  suggestion: z.string().max(60).nullable(),
  pos: z.string().max(30),
  gloss: z.string().max(80),
  queries: z.array(Query).max(3),
  backupQueries: z.array(Query).max(2),
});
export type Plan = z.infer<typeof Plan>;

export const Translated = z.object({ translation: z.string().min(1).max(900) });

export const Queries = z.object({ queries: z.array(Query).min(3).max(5), emoji: z.array(z.string().max(16)).max(3) });

export const Pick = z.object({ choice: z.number().int().min(0).max(OFFERED) });

export const Written = CardData.pick({ ipa: true, short: true, meaning: true, example: true, phrases: true, tip: true, situations: true }).extend({ phrases: z.array(z.string()).length(3), facts: WordFacts });

export const Described = z.object({ words: z.array(WordFacts.extend({ number: z.number().int() })) });

export const Situations = CardData.pick({ situations: true });

export const Checked = z.object({
  verdict: z.enum(['correct', 'fix']),
  usedWord: z.boolean(),
  points: z.array(CheckPoint).max(MAX_POINTS),
  better: z.string().min(1),
  otherWord: z.string().nullable(),
});
export type Checked = z.infer<typeof Checked>;

export const Looked = z.object({ term: z.string().min(1).max(60), meaning: z.string().min(1).max(120) });
export type Looked = z.infer<typeof Looked>;

/** The structures found in a text. */
export const Extracted = z.object({
  title: z.string().min(1).max(80),
  level: z.enum(CEFR),
  structures: z.array(z.object({ frame: z.string().min(3).max(120), line: z.string().min(1).max(400), gloss: z.string().min(1).max(80) })).max(8),
});
export type Extracted = z.infer<typeof Extracted>;
export const Taught = CardData.pick({ short: true, meaning: true, situations: true }).extend(Lesson.omit({ card: true, line: true }).shape);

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

/** The questions of an episode, and its words worth learning. */
export const Quiz = z.object({
  level: z.enum(CEFR),
  choices: z.array(z.object({ ask: z.string().min(1).max(200), options: z.array(z.string().min(1).max(160)).length(3), right: z.number().int().min(0).max(2), why: z.string().min(1).max(240) })).length(3),
  events: z.array(z.string().min(1).max(160)).length(4),
  talk: z.string().min(1).max(200),
  words: z.array(z.object({ term: z.string().min(1).max(MAX_TERM), gloss: z.string().min(1).max(200), native: z.string().min(1).max(120), line: z.string().min(1).max(600) })).min(3).max(8),
});
