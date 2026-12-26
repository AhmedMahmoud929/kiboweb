import { letters } from './term';

/** Longest run of joined lines before a new paragraph. */
const PARAGRAPH = 480;

/** Subtitles break lines in the middle of a sentence. Joins those, so that the text reads as text. */
export function flowing(text: string): string {
  let run = 0;
  return text.split(/\n+/).reduce((all, line) => {
    const goesOn = run > 0 && !/[.!?…:"”»]$/.test(all) && /^[\p{Ll}\p{N}]/u.test(line);
    const joined = goesOn && run < PARAGRAPH;
    run = joined ? run + line.length : line.length;
    return all ? `${all}${joined ? ' ' : '\n\n'}${line}` : line;
  }, '');
}

export interface Place { id: string; from: number; to: number }

/** Where sentences are in a text, whatever their case, punctuation and line breaks. Ones that are not there, or overlap an earlier one, are left out. */
export function locate(text: string, lines: { id: string; line: string }[]): Place[] {
  let flat = '';
  const at: number[] = [];
  let index = 0;
  for (const char of text) {
    for (const letter of letters(char)) {
      flat += letter;
      for (let i = 0; i < letter.length; i++) at.push(index);
    }
    index += char.length;
  }
  const places: Place[] = [];
  for (const { id, line } of lines) {
    const wanted = letters(line);
    const start = wanted ? flat.indexOf(wanted) : -1;
    const from = at[start];
    const last = at[start + wanted.length - 1];
    if (from === undefined || last === undefined) continue;
    // The full stop belongs to its sentence.
    const to = last + 1 + (/^[.!?…]+/.exec(text.slice(last + 1))?.[0].length ?? 0);
    if (!places.some((p) => from < p.to && p.from < to)) places.push({ id, from, to });
  }
  return places.sort((a, b) => a.from - b.from);
}
