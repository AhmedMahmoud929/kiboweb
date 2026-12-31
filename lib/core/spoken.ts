import type { Learning } from '../languages';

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
