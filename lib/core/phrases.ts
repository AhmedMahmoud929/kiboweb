// The lines of an episode, cut into what is shown and repeated one at a time.
import type { Cue } from './cues';
import { letters } from './term';

export interface Phrase extends Cue {
  /** Who says it, when the text names them. */
  who: string | null;
  /** The line it comes from. */
  line: number;
}
export type PhraseSize = 'sentence' | 'part';

const SPEAKER = /^(\p{Lu}[\p{L}.'’]*(?: \p{Lu}[\p{L}.'’]*){0,2}):\s+(?=\S)/u;
const SHORTENED = /\b(?:mr|mrs|ms|dr|prof|st|vs|etc|e\.g|i\.e|no|bzw|usw|ca|bspw|vb|sig|dott|sra|srta|mme|\p{Lu})\.$/iu;
/** "Am 3. Oktober" goes on, as German writes it. */
const DATE = /(?:^|\s)\d{1,2}\.$/;
/** Shorter than this, a piece is not worth saying by itself. */
const FEW = 3;
/** A part longer than this is cut again, before a joining word. */
const MANY = 12;
/** Inside a line the times are worked out, so there a little more is played on both sides. */
const MARGIN = 0.15;

const wordsIn = (text: string) => text.split(/\s+/).filter((w) => letters(w)).length;

/** The sentences of a paragraph. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.split(/(?<=[.?!…]["”“’'»)\]]*)\s+(?=["“„‘'«¿¡([–—-]*\s?[\p{Lu}\d¿¡])/u)) {
    const last = out.at(-1);
    if (last && (SHORTENED.test(last) || DATE.test(last))) out[out.length - 1] = `${last} ${piece}`;
    else out.push(piece);
  }
  return out;
}

const JOINS = /^(and|but|or|because|that|which|who|when|where|while|if|so|than)$/i;
const LINKS = /^(as|to|for|with|from|in|on|at|by|about|into|after|before)$/i;
/** Where to cut before one of these words, as close to the middle as there is. 0 when there is no good place. */
function nearMiddle(words: string[], before: RegExp): number {
  const middle = words.length / 2;
  // "1 in 10", "as many as 5" and "to and from" stay whole.
  const places = words.flatMap((w, i) => (i > FEW && i < words.length - FEW && before.test(w) && !/\d/.test(words[i - 1] ?? '') && !JOINS.test(words[i - 1] ?? '') && !LINKS.test(words[i - 1] ?? '') ? [i] : []));
  return places.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best), places[0] ?? 0);
}

function parts(sentence: string): string[] {
  return joinSmall(sentence.split(/(?<=[,;:—–]["”’')\]]*)\s+/u)).flatMap((part) => {
    if (wordsIn(part) <= MANY) return [part];
    const words = part.split(' ');
    const cut = nearMiddle(words, JOINS) || nearMiddle(words, LINKS);
    return cut ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [part];
  });
}

/** Puts a piece of one or two words together with the one after it, or before it at the end. */
function joinSmall(pieces: string[]): string[] {
  const out: string[] = [];
  for (const piece of pieces) {
    const last = out.at(-1);
    if (last && wordsIn(last) < FEW) out[out.length - 1] = `${last} ${piece}`;
    else out.push(piece);
  }
  const end = out.at(-1);
  if (out.length > 1 && end && wordsIn(end) < FEW) out.splice(-2, 2, `${out.at(-2)} ${end}`);
  return out;
}

/** Every sentence by itself, or every part of one. A line keeps its times; the pieces inside it share them by how much is said in each. */
export function phrasesOf(lines: Cue[], size: PhraseSize): Phrase[] {
  return lines.flatMap(({ from, to, text }, line): Phrase[] => {
    const who = SPEAKER.exec(text)?.[1] ?? null;
    const said = text.replace(SPEAKER, '');
    const whole = joinSmall(sentences(said));
    const pieces = size === 'part' ? whole.flatMap(parts) : whole;
    const length = pieces.map((p) => letters(p).length + 2);
    const all = length.reduce((a, b) => a + b, 0);
    let before = 0;
    return pieces.map((piece, i) => {
      const start = from + (before / all) * (to - from);
      before += length[i] ?? 0;
      const end = from + (before / all) * (to - from);
      return { who, line, text: piece, from: i === 0 || to <= from ? start : start - MARGIN, to: i === pieces.length - 1 || to <= from ? end : end + MARGIN };
    });
  });
}

/** How the learner moved the start and the end of a phrase, in seconds. */
export type Nudge = [start: number, end: number];
const SHORTEST = 0.4;
export function nudged({ from, to }: Pick<Cue, 'from' | 'to'>, [start, end]: Nudge = [0, 0]): { from: number; to: number } {
  const begin = Math.max(0, from + start);
  return { from: begin, to: Math.max(begin + SHORTEST, to + end) };
}

/** The phrase that belongs to a time. -1 before the first one. */
export const phraseAt = (phrases: Phrase[], time: number): number => phrases.findLastIndex((p) => p.from + MARGIN <= time + 0.2);
