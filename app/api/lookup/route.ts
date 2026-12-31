import { z } from 'zod';
import { app } from '@/lib/app';
import { Around, CEFR, MAX_CONTEXT, MAX_TERM, WORD_TOPICS, WORD_TYPES, Worth, Phrase } from '@/lib/contract';
import { AppError } from '@/lib/core/errors';
import { lookUp } from '@/lib/core/lookup';
import { frameKey } from '@/lib/core/frame';
import { near, normaliseInput } from '@/lib/core/term';
import { body, inPieces, route } from '@/lib/http';

const isType = (value: string | null): value is (typeof WORD_TYPES)[number] => !!value && (WORD_TYPES as readonly string[]).includes(value);
const isLevel = (value: string | null): value is (typeof CEFR)[number] => !!value && (CEFR as readonly string[]).includes(value);
const isTopic = (value: string | null): value is (typeof WORD_TOPICS)[number] => !!value && (WORD_TOPICS as readonly string[]).includes(value);

/** What is kept with a lookup besides its meaning. */
const Kept = Worth.extend({ phrase: Phrase.nullable(), /** Lookups from before structures were looked for have none, which is no reason to ask again. */ structure: Around.nullable().default(null) });
const keptIn = (text: string | null) => { const kept = Kept.safeParse(text && JSON.parse(text)); return kept.success ? kept.data : null; };

/** A lookup from before type, level, worth and phrase were kept is asked again. */
const aboutOf = (looked: { pos: string | null; cefr: string | null; topic: string | null; worth: string | null }) => {
  const kept = keptIn(looked.worth);
  if (!isType(looked.pos) || !isLevel(looked.cefr) || !kept) return null;
  const { phrase, structure, ...worth } = kept;
  return { pos: looked.pos, cefr: looked.cefr, topic: isTopic(looked.topic) ? looked.topic : null, worth, phrase, structure };
};

/** The meaning of a tapped word or of selected words in their sentence, the expression around a tapped word, and whether the learner already has it. `own` asks for the learner's own language. It comes in pieces: first the meaning, then all of it. */
export const POST = route(async (request) => {
  const input = await body(request, z.object({ word: z.string().trim().min(1).max(MAX_TERM), sentence: z.string().trim().max(600), before: z.string().trim().max(600).default(''), own: z.boolean().default(false) }));
  const { store, deps } = await app();
  const { learning, home, level, ...settings } = store.settings();
  const native = input.own ? home : settings.native;
  const word = normaliseInput(input.word);
  const sentence = near(input.sentence, input.word, MAX_CONTEXT);
  const mine = (text: string) => {
    const card = store.find(text);
    if (!card) return null;
    const { data } = card;
    // A card made without the learner's own language doesn't have it to show.
    const told = !data || data.native === native ? { meaning: data?.short.native ?? '', native } : data.home?.native === native ? { meaning: data.home.short, native } : input.own ? null : { meaning: data.short.native, native: data.native };
    return told && { term: data?.term ?? text, ...told, state: card.status === 'active' ? 'saved' as const : 'waiting' as const, id: card.id, pos: data?.pos ?? null, facts: data?.facts ?? null };
  };
  const saved = mine(word);
  return inPieces(async (send) => {
    // The card of the word is there at once, but here the word may be a part of something larger: "run" in "run out of".
    if (saved) send({ ...saved, pending: true });
    const early = (term: string, meaning: string, more: object = {}) => send(mine(term) ?? { term, meaning, native, state: 'new', id: null, pending: true, ...more });
    let looked = store.getLookup(native, word, sentence);
    let about = looked && aboutOf(looked);
    // Its own card says it already, and nothing new was asked about.
    if (saved && input.own) return saved;
    if (!looked || !about) {
      if (looked && !saved) early(looked.term, looked.meaning, { pos: looked.pos, cefr: looked.cefr, topic: looked.topic });
      try {
        const fresh = await lookUp(deps().ai, { learning, native }, level, word, sentence, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]), looked || saved ? undefined : (m) => early(m.term, m.meaning, { pos: m.type, cefr: m.cefr, topic: m.topic }), input.before);
        store.putLookup(native, word, sentence, fresh.term, fresh.meaning, { pos: fresh.type, cefr: fresh.cefr, topic: fresh.topic, worth: { ...fresh.worth, phrase: fresh.phrase, structure: fresh.structure } });
        looked = store.getLookup(native, word, sentence);
        about = looked && aboutOf(looked);
      } catch (error) {
        // An old cache can still give the meaning when the AI cannot be asked again.
        if (!looked && saved) return saved;
        if (!looked) throw error;
      }
    }
    if (!looked) throw new AppError('unavailable', 'the meaning of the word was not found');
    const instead = about?.worth.instead;
    const around = about?.phrase;
    const phrase = around ? { ...around, have: !!store.find(around.term) } : null;
    const frame = about?.structure;
    const structure = frame ? { ...frame, have: store.structures.frames(learning).some((f) => frameKey(f) === frameKey(frame.frame)) } : null;
    const card = mine(looked.term);
    // The meaning is the one it has in this sentence, also for a word whose card was made from another one.
    return { ...(card ? { ...card, ...(card.native === native && { meaning: looked.meaning }) } : { term: looked.term, meaning: looked.meaning, native, state: 'new' as const, id: null, pos: about?.pos ?? null, cefr: about?.cefr ?? null, topic: about?.topic ?? null, facts: null, worth: about ? { ...about.worth, have: !!instead && !!store.find(instead) } : null }), phrase, structure };
  });
});
