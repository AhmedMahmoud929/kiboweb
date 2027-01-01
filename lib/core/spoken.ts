import type { Learning } from '../languages';
import { diffWords } from './diff';
import { letters } from './term';

/** Words that keep their capital inside an English sentence. Names cannot be told apart; the check does not mind their case. */
const KEEPS = /^(I|I['’]\w+|Mondays?|Tuesdays?|Wednesdays?|Thursdays?|Fridays?|Saturdays?|Sundays?|January|February|March|April|June|July|August|September|October|November|December|English|Arabic|Egypt(ian)?|Mr|Mrs|Ms|Dr)$/;
/** In German every noun has a capital, so only words that never have one inside a sentence lose it. */
const GERMAN_SMALL = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|ich|du|er|es|wir|ihr|und|oder|aber|weil|dass|wenn|als|ob|denn|nicht|auch|noch|mit|von|zu|in|im|an|am|auf|für|bei|nach|aus|um|mein|meine|dein|deine|sein|seine|bin|bist|ist|sind|war|habe|hat|haben|dann|so|sehr|hier|da|wie|was)$/i;

function lowered(part: string, learning: Learning): string {
  const first = /^[\p{L}'’]+/u.exec(part)?.[0] ?? '';
  // Two capitals are an abbreviation.
  const stays = learning === 'de' ? !GERMAN_SMALL.test(first) : KEEPS.test(first) || /\p{Lu}.*\p{Lu}/u.test(first);
  return stays ? part : (learning === 'tr' ? part.charAt(0).toLocaleLowerCase('tr') : part.charAt(0).toLowerCase()) + part.slice(1);
}

/** Puts together what was heard between pauses. Browsers end a sentence at each pause, but a learner who stops to think is still in the same one. */
export function joinSpoken(parts: string[], learning: Learning): string {
  return parts.map((p) => p.trim()).filter(Boolean).reduce((said, part) => {
    if (!said) return part;
    // A question or an exclamation was really over.
    if (/[?!]$/.test(said)) return `${said} ${part}`;
    return `${said.replace(/[.…]+$/, '')} ${lowered(part, learning)}`;
  }, '');
}

/** Sounds of thinking. None of them is a word of its language. */
const SOUNDS: Record<Learning, string> = {
  en: 'u+h+m*|u+m+|e+r+m+|e+r|h+m+|m{2,}', de: 'ä+h+m*|ö+h+m*|e+h+m+|h+m+|m{2,}', fr: 'e+u+h+|h+e+u+|h+u+m+|h+m+|m{2,}', es: 'e+h+m*|e+m+|m{2,}|h+m+',
  it: 'e+h+m+|u+h+m*|m{2,}|h+m+', tr: 'ı{2,}|e{3,}|h+m+|m{2,}',
};
/** Said twice on purpose, or right that way: “very, very good”, “I had had enough”. */
const TWICE = new Set(['very', 'really', 'so', 'no', 'yes', 'yeah', 'bye', 'many', 'much', 'too', 'that', 'had', 'long', 'never', 'more', 'again', 'well', 'sehr', 'ja', 'nein', 'viel', 'die', 'der', 'das', 'sie', 'très', 'oui', 'non', 'nous', 'vous', 'muy', 'sí', 'molto', 'sì', 'piano', 'çok', 'evet', 'hayır', 'yavaş']);
/** The longest stretch that is looked for twice. */
const STRETCH = 5;
const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const keyOf = (word: string) => letters(word);

/** What someone said without the sounds of thinking and without words said twice in a row. It never touches a mistake. */
export function tidySpoken(text: string, learning: Learning): string {
  const sound = new RegExp(`^(?:${SOUNDS[learning]})[.,…]*$`, 'iu');
  const words: string[] = [];
  for (const word of wordsIn(text)) {
    if (sound.test(word.toLocaleLowerCase(learning))) {
      // The commas around the sound go with it.
      const last = words.at(-1);
      if (last && /,$/.test(word)) words[words.length - 1] = last.replace(/,$/, '');
      continue;
    }
    words.push(word);
    for (let n = Math.min(STRETCH, Math.floor(words.length / 2)); n > 0; n--) {
      const [first, second] = [words.slice(-2 * n, -n), words.slice(-n)];
      if (!second.every((w, i) => keyOf(w) && keyOf(w) === keyOf(first[i] ?? '')) || (n === 1 && TWICE.has(keyOf(word))) || first.some((w) => /[.?!]$/.test(w))) continue;
      // The second time has the punctuation that goes on.
      words.splice(-2 * n, 2 * n, ...first.slice(0, -1), (first.at(-1) ?? '').replace(/[,…]+$/, '') + (/[.,?!…]+$/.exec(second.at(-1) ?? '')?.[0] ?? ''));
      break;
    }
  }
  const [first, ...rest] = words;
  if (!first) return '';
  const up = /^\p{Lu}/u.test(text.trim());
  return [up ? first.charAt(0).toLocaleUpperCase(learning) + first.slice(1) : first, ...rest].join(' ');
}

/** Words that say something is taken back, or that fill a gap. */
const BACK = new Set(['no', 'sorry', 'wait', 'mean', 'actually', 'rather', 'like', 'know', 'well', 'so', 'okay', 'ok', 'yeah', 'nein', 'entschuldigung', 'also', 'moment', 'non', 'pardon', 'enfin', 'perdón', 'digo', 'bueno', 'scusa', 'cioè', 'hayır', 'pardon', 'yani', 'şey']);
const ENDING = /(?:ing|ed|es|s|en|er|est|ly|d|t|n)$/;
const stem = (word: string) => (word.length > 4 ? word.replace(ENDING, '') : word);
/** The same word in another form: changing one into the other would be a correction. */
const sameWord = (a: string, b: string) => { const [x, y] = [stem(a), stem(b)]; return x === y || (Math.min(x.length, y.length) > 2 && (x.startsWith(y) || y.startsWith(x))); };
/** How many letters have to change. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((next, up, j) => [...next, j ? Math.min(up + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + Number(a[i - 1] !== b[j - 1])) : i], []);
  return row[b.length] ?? 0;
}
/** "found" and "find", "send" and "sent", "keep" and "kept": what changes is the form. A longer word that only gains a t is another one: "recipe", "receipt". */
const frameOf = (word: string) => word.replace(/[aeiouyäöüıéèêëáíóúàìòù]+/g, '');
const sameFrame = (a: string, b: string) => { const [x, y] = [frameOf(a), frameOf(b)]; return x === y || ((Math.min(a.length, b.length) <= 5 || (/[dt]$/.test(x) && /[dt]$/.test(y))) && x.replace(/[dt]$/, '') === y.replace(/[dt]$/, '')); };
/** Small words that learners mix up. One in the place of another is a mistake, and not a wrong ear. */
const SMALL = new Set('is are was were am be been do does did done has have had make made a an the in on at to for of from with by this these that those he she his her him it its they them their we us our you your der die das den dem ein eine einen einem einer le la les un une des du el los las una il lo gli i'.split(' '));
const soundsLike = (a: string, b: string) => Math.min(a.length, b.length) > 2 && !sameWord(a, b) && !sameFrame(a, b) && !SMALL.has(a) && !SMALL.has(b) && apart(a, b) / Math.max(a.length, b.length) <= 0.6;

/** Whether `clean` is `said` with only hesitations, false starts and misheard words put right. A mistake that was corrected on the way says no: the learner would never hear of it. */
export function onlyTidied(said: string, clean: string): boolean {
  const all = wordsIn(clean).length;
  if (!all || all < wordsIn(said).length * 0.3) return false;
  const parts = diffWords(said, clean);
  let changed = 0;
  return parts.every((part, i) => {
    if (part.k === 'plain') return true;
    const words = wordsIn(part.t).map(keyOf).filter(Boolean);
    const before = parts[i - 1];
    if (part.k === 'added') {
      // Each new word takes the place of one that sounds like it.
      const gone = before?.k === 'cut' ? wordsIn(before.t).map(keyOf).filter(Boolean) : [];
      changed += words.length;
      return changed <= 1 + all / 8 && words.length <= gone.length && words.every((w, n) => soundsLike(gone[gone.length - words.length + n] ?? '', w));
    }
    const next = parts[i + 1];
    if (next?.k === 'added') return true;
    // Taken back: with a word that says so, or begun again right after.
    const after = wordsIn(next?.t ?? '').map(keyOf).slice(0, words.length + 2);
    const earlier = before?.k === 'plain' ? wordsIn(before.t).map(keyOf).slice(-words.length - 2) : [];
    return words.some((w) => BACK.has(w)) || words.some((w) => after.some((a) => sameWord(w, a))) || (after[0] !== undefined && (words.at(-1) ?? '').length > 1 && after[0].startsWith((words.at(-1) ?? '').slice(0, 2)))
      || (earlier.length > 0 && words.at(-1) === earlier.at(-1)) || words.every((w) => earlier.includes(w));
  });
}
