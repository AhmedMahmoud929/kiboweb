import { z } from 'zod';
import { MAX_LINE, SLIP_KINDS, type Cefr, type Slip, type StoryWord, type TalkFix, type TalkIdea, type TalkIdeal, type TalkKind, type TalkReview, type TalkScene, type TalkTurn } from '../contract';
import { isIn, LEARNING_INFO, type Learning, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import { has, strayLatin } from './check';
import type { Ai } from './deps';
import { AppError } from './errors';
import { frameParts, isFrame } from './frame';
import { tag } from './prompts';
import { cueOf, echoes, mannerOf, withoutEcho } from './manners';
import { howSystem, idealSystem, mannersFor, partnerSystem, reviewSystem, scenesSystem } from './talk-prompts';
import { onlyTidied } from './spoken';
import { letters } from './term';
import { revealsTerm, tokens, usesTerm } from './words';
import { wrongLanguage } from './validate';

type Learner = Tongues & { level: Cefr };

const Idea = z.object({ native: z.string().min(1).max(120), start: z.string().min(1).max(80) });
export const Scenes = z.object({ scenes: z.array(z.object({
  title: z.string().min(1).max(80),
  place: z.string().min(1).max(500),
  partner: z.object({ name: z.string().min(1).max(40), who: z.string().min(1).max(60), voice: z.enum(['woman', 'man']) }).nullable(),
  manner: z.string().max(40),
  goals: z.array(z.string().min(1).max(120)).length(3),
  opener: z.string().max(700),
  plan: z.string().max(1400),
  ideas: z.array(Idea).length(2),
  words: z.array(z.string().max(120)).max(6),
  queries: z.array(z.string().min(1).max(60)).min(2).max(5),
})).min(1).max(4) });
export const Answered = z.object({ say: z.string().min(1).max(MAX_LINE), reached: z.array(z.number().int()).max(6), over: z.boolean(), ideas: z.array(Idea).max(3), heard: z.string().max(MAX_LINE).nullable() });
const Fix = z.object({ said: z.string().min(1).max(400), better: z.string().min(1).max(500), from: z.string().min(1).max(120), to: z.string().min(1).max(160), why: z.string().min(1).max(240), kind: z.enum(SLIP_KINDS) });
export const Reviewed = z.object({
  praise: z.string().min(1).max(400), fixes: z.array(Fix).max(6),
  nicer: z.array(z.object({ said: z.string().min(1).max(400), better: z.string().min(1).max(400), why: z.string().max(240) })).max(3),
  goals: z.array(z.number().int()).max(6), model: z.string().max(4000).nullable(),
});
export const How = z.object({ say: z.string().min(1).max(400), term: z.string().min(1).max(60), note: z.string().max(200).nullable() });
export type How = z.infer<typeof How>;

const unusable = (what: string) => new AppError('unavailable', `the AI reply for ${what} was not usable`, 'bad_reply');
const lines = (texts: string[]) => texts.join('\n');

export interface SceneOrder extends Learner { kind: TalkKind; count: number; words: StoryWord[]; slips: Pick<Slip, 'kind' | 'from' | 'to'>[]; before: string[]; /** Ways of talking to choose from. */ manners: string[]; likes: string; wish: string | null }

export async function writeScenes(ai: Ai, order: SceneOrder, signal?: AbortSignal): Promise<TalkScene[]> {
  const { kind, count, words, slips, before, manners, likes, wish, native, level } = order;
  const parse = (data: unknown): Parsed<TalkScene[]> => {
    const parsed = parseWith(Scenes, data);
    if (!parsed.ok) return parsed;
    const problems: string[] = [];
    const left = [...manners];
    /** Two people of one batch never talk alike. */
    const mannerFor = (wanted: string) => left.splice(Math.max(0, left.indexOf(wanted)), 1)[0];
    const scenes = parsed.value.scenes.slice(0, count).map((s, i): TalkScene => {
      if (!isIn(native, s.place)) problems.push(wrongLanguage(`scenes[${i}].place`, order));
      if (!s.goals.every((g) => isIn(native, g))) problems.push(wrongLanguage(`scenes[${i}].goals`, order));
      if (kind !== 'tell' && !s.partner) problems.push(`scenes[${i}].partner is missing.`);
      if (kind !== 'write' && !letters(s.opener)) problems.push(`scenes[${i}].opener is empty.`);
      const { manner, ...rest } = s;
      return { ...rest, partner: kind === 'tell' ? null : s.partner, ...(kind === 'chat' && { manner: mannerFor(manner.trim()) }), words: words.filter((w) => s.words.some((t) => letters(t) === letters(w.term))).slice(0, 4), image: null };
    });
    return problems.length ? { ok: false, problems } : { ok: true, value: scenes };
  };
  const content = lines([
    tag('words', lines(words.map((w) => `${w.term}: ${w.gloss}`))),
    ...(manners.length ? [tag('manners', mannersFor(manners))] : []),
    ...(slips.length ? [tag('mistakes', lines(slips.map((s) => `${s.kind}: ${s.from} > ${s.to}`)))] : []),
    ...(before.length ? [tag('done_before', lines(before))] : []),
    ...(likes ? [tag('likes', likes)] : []),
    ...(wish ? [tag('wish', wish)] : []),
    'Write them.',
  ]);
  const { result } = await ask(ai, { job: 'write', system: scenesSystem(level, order, kind, count), content: [{ type: 'text', text: content }], toolName: 'write_scenes', schema: Scenes, maxTokens: 4000, urgent: Boolean(wish), signal }, parse);
  if (!result.ok) throw unusable('the scenes');
  return result.value;
}

export interface Line extends Learner { scene: TalkScene; turns: TalkTurn[]; /** What to use this time, when the scene is played again. */ toUse: string[] | null }

const script = (turns: TalkTurn[], name: string) => lines(turns.map((t) => `${t.by === 'me' ? 'Learner' : name}: ${t.text}`));

/** The partner's next line. */
export async function answerLine(ai: Ai, { scene, turns, toUse, ...learner }: Line, signal?: AbortSignal): Promise<{ say: string; reached: number[]; over: boolean; ideas: TalkIdea[]; /** The learner's line without what speaking left in it, when there was something. */ heard: string | null }> {
  const partner = scene.partner ?? { name: 'Sam', who: 'a friend' };
  const manner = mannerOf(scene);
  const heard = turns.at(-1)?.text ?? '';
  const [mine, theirs] = [turns.filter((t) => t.by === 'me'), turns.filter((t) => t.by === 'them')];
  /** Said back in surprise only by someone who does that, and not twice running. */
  const surprised = manner.echoes && !echoes(theirs.at(-1)?.text ?? '', mine.at(-2)?.text ?? '');
  const content = lines([
    tag('scene', scene.place), tag('plan', scene.plan), tag('goals', lines(scene.goals.map((g, i) => `${i}: ${g}`))),
    ...(toUse?.length ? [tag('to_use', lines(toUse))] : []),
    tag('conversation', script(turns, partner.name)),
    tag('this_line', cueOf(turns, manner, scene.title)),
    `Say the next line of ${partner.name}.${turns.at(-1)?.aloud ? ' The learner’s last line was spoken.' : ' The learner’s last line was typed: heard is null.'}`,
  ]);
  const parse = (data: unknown) => {
    const parsed = parseWith(Answered, data);
    if (!parsed.ok) return parsed;
    // Without the name in front, and without what cannot be said aloud.
    const say = parsed.value.say.replace(new RegExp(`^\\s*${partner.name.replace(/[^\p{L}\p{N} ]/gu, '.')}\\s*:\\s*`, 'iu'), '').replace(/\*[^*]*\*|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    return letters(say) ? { ok: true as const, value: { ...parsed.value, say: surprised ? say : withoutEcho(say, heard) } } : { ok: false as const, problems: ['say has to be a spoken line.'] };
  };
  const { result } = await ask(ai, { job: 'check', system: partnerSystem(learner.level, learner, partner, manner, toUse !== null), content: [{ type: 'text', text: content }], toolName: 'answer_line', schema: Answered, maxTokens: 700, urgent: true, signal }, parse);
  if (!result.ok) throw unusable('the next line');
  const { say, reached, over, ideas } = result.value;
  const last = turns.at(-1);
  const meant = result.value.heard?.replace(/\s+/g, ' ').trim() ?? '';
  return { heard: last?.aloud && meant !== last.text && onlyTidied(last.text, meant) ? meant : null, say, reached: placesIn(reached, scene.goals), over, ideas: ideas.slice(0, 2) };
}

const placesIn = (places: number[], list: unknown[]) => [...new Set(places)].filter((n) => n >= 0 && n < list.length).sort((a, b) => a - b);

/** Feedback on a conversation, a talk or a text. What it says about words that were never said is left out. */
export async function reviewTalk(ai: Ai, { kind, scene, turns, ...learner }: Learner & { kind: TalkKind; scene: TalkScene; turns: TalkTurn[] }, signal?: AbortSignal): Promise<TalkReview> {
  const mine = turns.filter((t) => t.by === 'me').map((t) => t.text);
  const all = mine.join('\n');
  const content = lines([
    tag('situation', scene.place), ...(scene.goals.length ? [tag('goals', lines(scene.goals.map((g, i) => `${i}: ${g}`)))] : []),
    ...(kind === 'chat' ? turns.map((t) => tag(t.by === 'me' ? 'learner' : 'partner', t.text)) : [...(scene.opener ? [tag(kind === 'write' ? 'message' : 'question', scene.opener)] : []), tag('learner', all)]),
  ]);
  const wrong = (f: z.infer<typeof Fix>) => !mine.some((line) => has(line, f.said)) ? `said "${f.said}" is not a sentence of the learner, word for word.`
    : !has(f.said, f.from) ? `from "${f.from}" must be the learner's exact words inside said.`
    : !has(f.better, f.to) ? `to "${f.to}" must be written exactly as in better.`
    : letters(f.said) === letters(f.better) ? `better is the same as said: "${f.said}".` : null;
  const parse = (data: unknown): Parsed<z.infer<typeof Reviewed>> => {
    const parsed = parseWith(Reviewed, data);
    if (!parsed.ok) return parsed;
    const { praise, fixes, nicer, model } = parsed.value;
    const stray = strayLatin([praise, ...fixes.map((f) => f.why), ...nicer.map((n) => n.why)], learner, [all, scene.opener, scene.partner?.name ?? '', ...turns.map((t) => t.text), model ?? '', ...[...fixes, ...nicer].map((f) => f.better)]);
    const problems = [
      ...fixes.map(wrong).filter((p) => p !== null).map((p) => `fixes: ${p}`),
      ...(kind !== 'chat' && !model ? ['model must not be empty.'] : []),
      ...(isIn(learner.native, praise) ? [] : [wrongLanguage('praise', learner)]),
      ...(stray.length ? [`praise and why must be in Arabic letters: ${stray.join(', ')} is not a word being taught.`] : []),
    ];
    return problems.length ? { ok: false, problems } : parsed;
  };
  const { result, data } = await ask(ai, { job: 'check', system: reviewSystem(learner.level, learner, kind), content: [{ type: 'text', text: content }], toolName: 'review_talk', schema: Reviewed, maxTokens: 3500, urgent: true, signal }, parse);
  const got = result.ok ? result : parseWith(Reviewed, data);
  if (!got.ok) throw unusable('the feedback');
  const { praise, fixes, nicer, goals, model } = got.value;
  return {
    praise, model: kind === 'chat' ? null : model, goals: placesIn(goals, scene.goals),
    fixes: fixes.filter((f) => !wrong(f)).map((f): TalkFix => ({ id: crypto.randomUUID(), ...f })),
    nicer: nicer.filter((n) => mine.some((line) => has(line, n.said)) && letters(n.said) !== letters(n.better)).slice(0, 2),
  };
}

export const Ideal = z.object({
  way: z.string().min(1).max(700),
  turns: z.array(z.object({ by: z.enum(['me', 'them']), text: z.string().min(1).max(MAX_LINE), instead: z.number().int().nullable(), why: z.string().max(240).nullable() })).min(3).max(30),
});
/** A conversation as it should have gone, each line of the learner beside the one it replaces. */
export async function idealTalk(ai: Ai, { scene, turns, ...learner }: Learner & { scene: TalkScene; turns: TalkTurn[] }, signal?: AbortSignal): Promise<TalkIdeal> {
  const partner = scene.partner ?? { name: 'Sam', who: 'a friend' };
  const mine = turns.filter((t) => t.by === 'me').map((t) => t.text);
  let n = 0;
  const content = lines([
    tag('situation', scene.place), tag('plan', scene.plan), tag('goals', lines(scene.goals)), tag('partner_is', `${partner.name}, ${partner.who}. ${mannerOf(scene).how}`),
    ...turns.map((t) => (t.by === 'me' ? tag('learner', `${++n}: ${t.text}`) : tag('partner', t.text))),
    'Write how it should have gone.',
  ]);
  const { result } = await ask(ai, { job: 'write', system: idealSystem(learner.level, learner), content: [{ type: 'text', text: content }], toolName: 'ideal_talk', schema: Ideal, maxTokens: 5000, urgent: true, signal }, (data): Parsed<TalkIdeal> => {
    const parsed = parseWith(Ideal, data);
    if (!parsed.ok) return parsed;
    const problems: string[] = [];
    const { way } = parsed.value;
    if (!isIn(learner.native, way)) problems.push(wrongLanguage('way', learner));
    const opener = turns[0]?.by === 'them' ? turns[0].text : scene.opener;
    // The first line is the one that was really said, whatever was made of it.
    const rest = parsed.value.turns[0]?.by === 'them' ? parsed.value.turns.slice(1) : parsed.value.turns;
    if (rest.some((t, i) => t.by !== (i % 2 ? 'them' : 'me'))) problems.push('turns: "them" and "me" have to take turns, beginning with "them".');
    if (rest.some((t) => t.by === 'me' && !isIn(learner.learning, t.text))) problems.push(`every text must be in ${LEARNING_INFO[learner.learning].name}.`);
    if (problems.length) return { ok: false, problems };
    let last = 0;
    return { ok: true, value: { way, turns: [{ by: 'them', text: opener, said: null, why: null }, ...rest.map(({ by, text, instead, why }) => {
      // A number that is not there, or goes back, is left out: the line is still good.
      const said = by === 'me' && instead !== null && instead > last ? mine[instead - 1] : undefined;
      if (said !== undefined && instead !== null) last = instead;
      return { by, text, said: said ?? null, why: by === 'me' && why && isIn(learner.native, why) ? why : null };
    })] } };
  });
  if (!result.ok) throw unusable('the ideal conversation');
  return result.value;
}

/** How to say what the learner has in mind. */
export async function howToSay(ai: Ai, learner: Learner, meaning: string, about: string, signal?: AbortSignal): Promise<How> {
  const { result } = await ask(ai, { job: 'check', system: howSystem(learner.level, learner), content: [{ type: 'text', text: lines([tag('situation', about), tag('meaning', meaning)]) }], toolName: 'how_to_say', schema: How, maxTokens: 400, urgent: true, signal }, (data) => {
    const parsed = parseWith(How, data);
    return parsed.ok && !isIn(learner.learning, parsed.value.say) ? { ok: false, problems: [`say must be in ${LEARNING_INFO[learner.learning].name}.`] } : parsed;
  });
  if (!result.ok) throw unusable('the sentence');
  return result.value;
}

/** Whether a word or structure of the learner is in what they said. */
export function usedIn(text: string, term: string, learning: Learning): boolean {
  if (!isFrame(term)) return tokens(term).length > 1 ? revealsTerm(text, term, learning) : usesTerm(text, term, learning);
  return frameParts(term).filter((p) => !p.slot && letters(p.text)).every((p) => has(text, p.text));
}

/** Whether a repair is in a longer talk or text: the right part is there, and the wrong one is gone from where it was. */
export function isMended(text: string, { said, from, to }: Pick<TalkFix, 'said' | 'from' | 'to'>): boolean {
  if (!has(text, to)) return false;
  if (has(to, from)) return true;
  // One word alone may be right somewhere else, so it is looked for with its neighbours.
  const all = tokens(said);
  const [word, ...more] = tokens(from);
  const at = word && !more.length ? all.indexOf(word) : -1;
  return !has(text, at < 0 ? from : all.slice(Math.max(0, at - 1), at + 2).join(' '));
}

/** A sentence said right: the repaired part is there, and the wrong one is gone. */
export function isRepaired(said: string, { from, to, better }: Pick<TalkFix, 'from' | 'to' | 'better'>): boolean {
  if (letters(said) === letters(better)) return true;
  // What stays wrong may be a part of what is right: "need" in "need to".
  return has(said, to) && (has(to, from) || !has(said, from)) && tokens(said).length >= tokens(better).length * 0.6;
}

/** An explanation that does not say the answer yet. */
export function veiled(why: string, answer: string): string {
  const part = answer.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return part ? why.replace(new RegExp(`(?<![\\p{L}\\p{N}])${part}(?![\\p{L}\\p{N}])`, 'giu'), '___') : why;
}

export const wordCount = (text: string) => tokens(text).length;
export const perMinute = (text: string, seconds: number) => (seconds >= 5 ? Math.round((wordCount(text) / seconds) * 60) : 0);
