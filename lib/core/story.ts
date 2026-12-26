import type { Cefr, Chapter, StoryTaste, StoryWord } from '../contract';
import { isIn, type Learning, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { frameParts, isFrame } from './frame';
import { STORY_WORDS, storySystem, tag, type StoryPart } from './prompts';
import { Told } from './schemas';
import { letters } from './term';
import { isFormOf, tokens, usesTerm } from './words';
import { wrongLanguage } from './validate';

/** Words offered to the writer. It leaves out the ones that do not fit. */
export const OFFERED: Record<StoryTaste['length'], number> = { short: 6, medium: 9, long: 12 };
const FEWEST = 2;
const TOLD_KEPT = 12;

export interface Told1 { title: string; plan: string; chapter: Chapter }
export interface StoryOrder extends StoryPart, Tongues {
  likes: string;
  words: StoryWord[];
  /** Titles and teasers of older stories. */
  before: string[];
  /** The story so far, from its second chapter on. */
  soFar: { title: string; plan: string; chapters: Chapter[] } | null;
}

/** The word a marked part stands for. Null when it is none of them. */
function wordOf(part: string, words: StoryWord[], learning: Learning): StoryWord | null {
  const said = tokens(part);
  return words.find(({ term }) => {
    if (!isFrame(term)) return said.length <= tokens(term).length + 3 && usesTerm(part, term, learning);
    const fixed = frameParts(term).filter((p) => !p.slot).flatMap((p) => tokens(p.text));
    return said.length > 0 && said.filter((w) => fixed.some((f) => isFormOf(w, f, learning))).length * 2 > said.length;
  }) ?? null;
}

/** Keeps the asterisks around the learner's words and takes all others away. */
function clean(paragraph: string, words: StoryWord[], learning: Learning, used: Set<StoryWord>): string {
  const parts = paragraph.replace(/\s+/g, ' ').trim().split('*');
  // A lone asterisk marks nothing.
  if (parts.length % 2 === 0) return parts.join('');
  return parts.map((part, i) => {
    if (i % 2 === 0) return part;
    const word = wordOf(part, words, learning);
    if (word) used.add(word);
    return word ? `*${part}*` : part;
  }).join('');
}

export async function writeChapter(ai: Ai, order: StoryOrder): Promise<Told1> {
  const { learning, native, words, soFar, likes, before, length, number, total } = order;
  const parse = (data: unknown): Parsed<Told1> => {
    const parsed = parseWith(Told, data);
    if (!parsed.ok) return parsed;
    const { title, plan, paragraphs: told, ...rest } = parsed.value;
    const used = new Set<StoryWord>();
    const paragraphs = told.map((p) => clean(p, words, learning, used)).filter((p) => letters(p));
    const problems: string[] = [];
    const size = tokens(paragraphs.join(' ')).length;
    const wanted = STORY_WORDS[length];
    if (size < wanted * 0.55 || size > wanted * 1.7) problems.push(`the story has ${size} words; write about ${wanted}.`);
    if (used.size < Math.min(FEWEST, words.length)) problems.push(`at least ${Math.min(FEWEST, words.length)} of the words in <words> must be in the story, each use between asterisks.`);
    rest.choices.forEach((c, i) => {
      if (!isIn(native, c.why)) problems.push(wrongLanguage(`choices[${i}].why`, { learning, native }));
      if (new Set(c.options.map(letters)).size < 3) problems.push(`choices[${i}] has two options that say the same.`);
    });
    if (new Set(rest.events.map(letters)).size < 4) problems.push('events must be 4 different things.');
    if (problems.length) return { ok: false, problems };
    const plain = <T extends string | string[]>(text: T) => (Array.isArray(text) ? text.map((t) => t.replaceAll('*', '')) : text.replaceAll('*', '')) as T;
    return { ok: true, value: {
      title: plain(title), plan,
      chapter: {
        heading: plain(rest.heading), teaser: plain(rest.teaser), paragraphs, words: words.filter((w) => used.has(w)),
        choices: rest.choices.map((c) => ({ ...c, ask: plain(c.ask), options: plain(c.options) })), events: plain(rest.events), talk: plain(rest.talk),
      },
    } };
  };
  const content = [
    tag('words', words.map((w) => `${w.term}: ${w.gloss}`).join('\n')),
    ...(likes ? [tag('likes', likes)] : []),
    ...(!soFar && before.length ? [tag('told_before', before.slice(0, TOLD_KEPT).join('\n'))] : []),
    ...(soFar ? [tag('title', soFar.title), tag('plan', soFar.plan), ...soFar.chapters.map((c, i) => tag(`chapter_${i + 1}`, `${c.heading}\n${c.paragraphs.join('\n').replaceAll('*', '')}`))] : []),
    soFar ? `Write chapter ${number} of ${total}.` : 'Write it.',
  ].join('\n');
  const { result } = await ask(ai, { job: 'write', system: storySystem(order, order), content: [{ type: 'text', text: content }], toolName: 'write_story', schema: Told, maxTokens: 6000 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the story stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}

/** A paragraph as sentences, so that a tapped word is looked up in its own. Marks that would be torn apart are dropped. */
export function sentencesOf(paragraph: string, learning: Learning): string[] {
  const parts = [...new Intl.Segmenter(learning, { granularity: 'sentence' }).segment(paragraph)].map((s) => s.segment);
  return parts.map((s) => ((s.match(/\*/g) ?? []).length % 2 ? s.replaceAll('*', '') : s));
}

export interface Gap { before: string; after: string; word: string; term: string; native: string }
/** Sentences of the chapter with one of its words left out, at most one for each word. Structures have too many parts for one gap. */
export function gapsOf({ paragraphs, words }: Chapter, learning: Learning): Gap[] {
  const lines = paragraphs.flatMap((p) => sentencesOf(p, learning)).map((s) => s.trim());
  return words.filter((w) => !isFrame(w.term)).flatMap((w) => {
    for (const line of lines) {
      const parts = line.split('*');
      const at = parts.findIndex((part, i) => i % 2 === 1 && usesTerm(part, w.term, learning));
      const plain = (list: string[]) => list.join('');
      const [before, after] = [plain(parts.slice(0, at)), plain(parts.slice(at + 1))];
      // A line of two words gives nothing to go by.
      if (at >= 0 && tokens(before + after).length >= 4) return [{ before, after, word: parts[at] ?? '', term: w.term, native: w.native }];
    }
    return [];
  });
}

/** `form` is the right word in another form: "hesitate" where the story has "hesitates". */
export function checkGap(gap: Gap, typed: string, learning: Learning): 'right' | 'form' | 'wrong' {
  if (letters(typed) === letters(gap.word)) return 'right';
  const [said, wanted] = [tokens(typed), tokens(gap.term)];
  return said.length > 0 && said.length === wanted.length && said.every((w, i) => isFormOf(w, wanted[i] ?? '', learning) || w === tokens(gap.word)[i]) ? 'form' : 'wrong';
}

/** An order that is not already the right one. */
export function shuffled(length: number, random: () => number = Math.random): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
  }
  return order.every((n, i) => n === i) ? [...order.slice(1), 0] : order;
}

/** Reading time at a learner's pace. */
export const minutesOf = ({ paragraphs }: Pick<Chapter, 'paragraphs'>, level: Cefr): number =>
  Math.max(1, Math.round(tokens(paragraphs.join(' ')).length / ({ A1: 60, A2: 80, B1: 110, B2: 140, C1: 170, C2: 200 } as const)[level]));
