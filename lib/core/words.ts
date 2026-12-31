// Enough inflection to tell whether a sentence uses the studied word. Not a general stemmer.
import type { Learning } from '../languages';
import { lower } from './lower';
import { isTurkishForm } from './turkish';

const IRREGULAR: Record<string, string> = {
  be: 'am is are was were been being', bear: 'bore borne born', beat: 'beaten', become: 'became', begin: 'began begun',
  bend: 'bent', bite: 'bit bitten', blow: 'blew blown', break: 'broke broken', bring: 'brought', build: 'built',
  buy: 'bought', catch: 'caught', choose: 'chose chosen', come: 'came', creep: 'crept', deal: 'dealt', dig: 'dug',
  do: 'does did done', draw: 'drew drawn', drink: 'drank drunk', drive: 'drove driven', eat: 'ate eaten',
  fall: 'fell fallen', feed: 'fed', feel: 'felt', fight: 'fought', find: 'found', fling: 'flung', fly: 'flew flown flies',
  forget: 'forgot forgotten', forgive: 'forgave forgiven', freeze: 'froze frozen', get: 'got gotten',
  give: 'gave given', go: 'goes went gone', grind: 'ground', grow: 'grew grown', hang: 'hung', have: 'has had',
  hear: 'heard', hide: 'hid hidden', hold: 'held', keep: 'kept', kneel: 'knelt', know: 'knew known', lay: 'laid',
  lead: 'led', leave: 'left', lend: 'lent', lie: 'lay lain lying', light: 'lit', lose: 'lost', make: 'made',
  mean: 'meant', meet: 'met', pay: 'paid', ride: 'rode ridden', ring: 'rang rung', rise: 'rose risen', run: 'ran',
  say: 'said', see: 'saw seen', seek: 'sought', sell: 'sold', send: 'sent', shake: 'shook shaken', shine: 'shone',
  shoot: 'shot', shrink: 'shrank shrunk', sing: 'sang sung', sink: 'sank sunk', sit: 'sat', sleep: 'slept',
  slide: 'slid', speak: 'spoke spoken', spend: 'spent', spin: 'spun', stand: 'stood', steal: 'stole stolen',
  stick: 'stuck', sting: 'stung', strike: 'struck stricken', swear: 'swore sworn', sweep: 'swept', swim: 'swam swum',
  swing: 'swung', take: 'took taken', teach: 'taught', tear: 'tore torn', tell: 'told', think: 'thought',
  throw: 'threw thrown', understand: 'understood', wake: 'woke woken', wear: 'wore worn', weave: 'wove woven',
  win: 'won', wind: 'wound', write: 'wrote written',
  man: 'men', woman: 'women', child: 'children', person: 'people', foot: 'feet', tooth: 'teeth', mouse: 'mice',
  goose: 'geese', criterion: 'criteria', phenomenon: 'phenomena', leaf: 'leaves', life: 'lives', half: 'halves',
  knife: 'knives', shelf: 'shelves',
};

/** These change with the person: "I'm over it" is also said as "she is over it". */
const PERSON_WORDS = new Set(
  "a an the your my his her its our their one's be is am are it i you he she we they me i'm i've i'll i'd it's you're he's she's we're they're that's there's".split(' '),
);
const FUNCTION_WORDS = new Set([
  ...PERSON_WORDS, ...'to of on in at by for with from up out off over into onto down about and or someone something'.split(' '),
]);

export function tokens(text: string): string[] {
  return lower(text).replace(/[\u2018\u2019]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
}

function bases(form: string): string[] {
  const out = [form];
  const cut = (suffix: string, add = '') => {
    if (form.length > suffix.length + 1 && form.endsWith(suffix)) out.push(form.slice(0, -suffix.length) + add);
  };
  cut("'s");
  cut('s');
  cut('es');
  cut('ies', 'y');
  cut('ied', 'y');
  cut('d');
  cut('r');
  cut('ying', 'ie');
  cut('ier', 'y');
  cut('iest', 'y');
  cut('ily', 'y');
  for (const suffix of ['ed', 'ing', 'er', 'est']) {
    cut(suffix);
    cut(suffix, 'e');
    const stem = form.slice(0, -suffix.length);
    if (form.endsWith(suffix) && stem.length > 2 && stem.at(-1) === stem.at(-2)) out.push(stem.slice(0, -1));
  }
  return out;
}

const unaccented = (word: string) => word.replaceAll('ß', 'ss').replaceAll('ı', 'i').normalize('NFKD').replace(/\p{M}/gu, '');

/** For the other languages: the same word when most of it from the front is the same. Irregular verbs are missed. */
function sameStem(a: string, b: string): boolean {
  const [x, y] = [unaccented(a), unaccented(b)];
  if (x === y) return true;
  let same = 0;
  while (same < x.length && x[same] === y[same]) same++;
  return same >= 3 && same >= Math.max(x.length, y.length) * 0.6;
}

export function isFormOf(form: string, base: string, learning: Learning): boolean {
  if (learning === 'tr') return isTurkishForm(unaccented(form), unaccented(base));
  if (learning !== 'en') return sameStem(form, base);
  if (bases(form).includes(base)) return true;
  return IRREGULAR[base]?.split(' ').includes(form) ?? false;
}

/** The word of a phrase that carries it: "run" in "run out of", "purpose" in "on purpose". */
export function keyWord(term: string, learning: Learning): string {
  const parts = tokens(term);
  if (learning !== 'en') return parts.reduce((longest, p) => (p.length > longest.length ? p : longest), '');
  return parts.find((p) => !FUNCTION_WORDS.has(p)) ?? parts.find((p) => !PERSON_WORDS.has(p)) ?? parts[0] ?? '';
}

/** Every irregular form that begins with another letter than its word. "be" is a person word and never looked for. */
const mayBeFormOf = (form: string, base: string, learning: Learning) => (learning !== 'en' || form[0] === base[0] || base === 'go') && isFormOf(form, base, learning);
const WORDS = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/** Where these words and phrases stand in a text, in any form and in order, without overlaps. "be over a cold" is found in "I'm over my cold": the words that change with the person may be others or missing. */
export function findTerms(text: string, terms: readonly string[], learning: Learning): [number, number][] {
  if (!terms.length) return [];
  const words = [...text.matchAll(WORDS)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: lower(m[0]).replaceAll('’', "'") }));
  const places: [number, number][] = [];
  for (const term of terms) {
    const all = tokens(term);
    const own = learning === 'en' ? all.filter((w) => !PERSON_WORDS.has(w)) : all;
    // "I'm over it" is only small words: "over" alone would be everywhere, so all of it has to be there.
    const loose = learning === 'en' && own.some((w) => !FUNCTION_WORDS.has(w));
    const wanted = loose ? own : all;
    const [first, ...rest] = wanted;
    if (!first) continue;
    words.forEach((start, i) => {
      if (!mayBeFormOf(start.word, first, learning)) return;
      let at = i;
      for (const part of rest) {
        at++;
        while (loose && words[at] && PERSON_WORDS.has(words[at]!.word)) at++;
        if (!words[at] || !mayBeFormOf(words[at]!.word, part, learning)) return;
      }
      places.push([start.at, words[at]!.end]);
    });
  }
  places.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let free = 0;
  return places.filter(([from, to]) => from >= free && ((free = to), true));
}

export function usesTerm(text: string, term: string, learning: Learning): boolean {
  const key = keyWord(term, learning);
  return tokens(text).some((t) => isFormOf(t, key, learning));
}

/** True when the term itself, in any inflection, appears as written: used to stop a task giving the answer away. */
export function revealsTerm(text: string, term: string, learning: Learning): boolean {
  if (learning !== 'en') return usesTerm(text, term, learning);
  const wanted = tokens(term).filter((w) => !['a', 'an', 'the'].includes(w));
  const got = tokens(text).filter((w) => !['a', 'an', 'the'].includes(w));
  return wanted.length > 0 && got.some((_, i) => wanted.every((w, j) => isFormOf(got[i + j] ?? '', w, learning)));
}
