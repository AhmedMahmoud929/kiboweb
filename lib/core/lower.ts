/** Letters that only Turkish has: a word with one of them has "ı" as its small "I". */
const TURKISH = /[ğĞşŞıİ]/;

/** In small letters. JavaScript makes "İ" two characters and "I" always "i", so "İşte" and "Işık" would not be the same as in the middle of a sentence. */
export const lower = (text: string): string => (TURKISH.test(text) ? text.replace(/[\p{L}\p{M}]+/gu, (word) => (TURKISH.test(word) ? word.toLocaleLowerCase('tr') : word.toLowerCase())) : text.toLowerCase());
