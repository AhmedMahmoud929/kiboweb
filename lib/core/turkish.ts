// Turkish puts ending after ending on a word: "ev", "evlerimizden". Whether what follows a stem can be such endings, and not another word.

/** Without marks, as words.ts compares them: "ı" and "ü" are "i" and "u". So every ending is written with few vowels. */
const A = '[ae]';
const I = '[iu]';
/** Of a noun or an adjective, and of the person who is one: "evdeyim". */
const NOUN = [`l${A}r`, `${I}?m`, `${I}?n`, `s?${I}`, `${I}?m${I}z`, `${I}?n${I}z`, `y${I}`, `y?${A}`, `n?${I}n`, `n${I}`, `n${A}`, `n?[dt]${A}n?`, `y?l${A}`, `c${A}`, 'ki', `[dt]${I}r`, `y?[dt]${I}[mnk]?`, `y?m${I}s`, `y?s${A}[mnk]?`, `y${I}[mz]`, `${I}z`, `s${I}n(${I}z)?`, `y?ken`].join('|');
const VERB = [`${I}?yor`, `[dt]${I}[mnk]?`, `m${I}s`, `[aeiu]?r`, `m${A}z?`, `m${I}`, `y?${A}c${A}[kg]`, `y?${I}p`, `y?${I}nc${A}`, `y?${A}r${A}k`, `[dt]${I}[kg]`, `y?${A}n`, `y?${A}b${I}l`, `y?${A}m${A}`, `m${A}[kl]`, `m${A}kt${A}`, `y?${A}l${I}m`, `y?${A}y${I}m`, `s${A}[mnk]?`, `s${I}n(l${A}r)?`, `m${A}l${I}`, `${I}[ln]`, `[dt]${I}r`, `${I}t`].join('|');
const NOUN_END = new RegExp(`^(?:${NOUN})$`);
const VERB_END = new RegExp(`^(?:${VERB})$`);
/** The letters of the longest one, "sinlar". */
const LONGEST = 6;

/** Whether this is nothing but endings: of a verb first, if it is one, and then of a noun. It goes from letter to letter, because one pattern for all of them would try every way to cut "ininininin", which takes minutes. */
function areEndings(rest: string, verb: boolean): boolean {
  if (!rest) return true;
  /** Where an ending can stop, and whether one of a verb or of a noun can follow. */
  const verbs = new Set(verb ? [0] : []);
  const nouns = new Set(verb ? [] : [0]);
  for (let at = 0; at < rest.length; at++)
    for (let to = at + 1; to <= Math.min(rest.length, at + LONGEST); to++) {
      const piece = rest.slice(at, to);
      if (nouns.has(at) && NOUN_END.test(piece)) nouns.add(to);
      if (verbs.has(at) && VERB_END.test(piece)) { verbs.add(to); nouns.add(to); }
    }
  return nouns.has(rest.length);
}

const SOFT: Record<string, string> = { p: 'b', c: 'c', k: 'g', t: 'd' };
/** These change more than an ending. */
const OTHERS: Record<string, string> = {
  ben: 'bana', sen: 'sana', o: 'onu ona onun onda ondan onlar onlari onlara onlarin onlarda onlardan', bu: 'bunu buna bunun bunda bundan bunlar bunlari bunlara bunlarin', su: 'sunu suna sunun sunda sundan sunlar suyu suya suyun suyum suyumu',
  demek: 'diyor diyorum diyorsun diyoruz diyorlar diyordu diyecek diyecegim diyen diye diyerek diyince', yemek: 'yiyor yiyorum yiyorsun yiyoruz yiyorlar yiyordu yiyecek yiyecegim yiyen yiyerek yiyip yiyince',
};

type Ends = (form: string) => boolean;
const made = new Map<string, Ends>();

function endsOf(base: string): Ends {
  const stem = /..m[ae]k$/.test(base) ? base.slice(0, -3) : null;
  const ways: [string, boolean][] = [[base, false]];
  const softer = (word: string) => { const soft = SOFT[word.at(-1) ?? '']; return soft ? word.slice(0, -1) + soft : null; };
  /** Only before a vowel: "kitap" and "kitabı", "git" and "gidiyor". */
  const soft = softer(base);
  if (soft && base.length > 2) ways.push([soft, false]);
  // "isim" and "ismi", "şehir" and "şehri".
  const short = /^(.*[aeiou].?[^aeiou])[iu]([^aeiou])$/.exec(base);
  const dropped = short && short[1]!.length <= 3 ? short[1]! + short[2]! : null;
  if (stem) {
    ways.push([stem, true]);
    // Only the few verbs that do it: "gitmek", "etmek", "tatmak", "gütmek" and those made with "etmek".
    if (/(^|[^aeiou])(git|et|tat|gut)$/.test(stem)) ways.push([softer(stem) ?? stem, true]);
  }
  return (form) => {
    if (OTHERS[base]?.split(' ').includes(form)) return true;
    if (ways.some(([start, verb], i) => form.startsWith(start) && areEndings(form.slice(start.length), verb) && (start === base || start === stem || i === 0 || /^[aeiou]/.test(form.slice(start.length))))) return true;
    if (dropped && form.startsWith(dropped) && /^[aeiu]/.test(form.slice(dropped.length)) && areEndings(form.slice(dropped.length), false)) return true;
    // "başlamak" and "başlıyor".
    return Boolean(stem && /[ae]$/.test(stem) && new RegExp(`^${stem.slice(0, -1)}[iu]yor`).test(form) && areEndings(form.slice(stem.length), true));
  };
}

/** Both without marks and in small letters. A name keeps its endings behind an apostrophe: "Ankara'dan". */
export function isTurkishForm(form: string, base: string): boolean {
  let ends = made.get(base);
  if (!ends) {
    if (made.size > 5000) made.clear();
    made.set(base, (ends = endsOf(base)));
  }
  return ends(form.replace(/['’]/g, ''));
}
