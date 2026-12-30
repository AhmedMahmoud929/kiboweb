import { CardData, type CardImage, type Cefr, type Situation } from '../contract';
import type { Tongues } from '../languages';
import { plain } from './answers';
import { ask, parseWith, type Parsed } from './ask';
import type { Content, Deps, Photo } from './deps';
import { AppError } from './errors';
import { isFrame } from './frame';
import { kindProblems, translates } from './kinds';
import { draw, DRAWN } from './drawing';
import { altOf, creditOf, findPhotos, OFFERED } from './photos';
import { momentsSystem, pickSceneSystem, pickSystem, planSystem, queriesSystem, sceneSystem, tag, writeSystem } from './prompts';
import { MomentSearches, Pick, Plan, Queries, Written } from './schemas';
import { dictionaryForm, normaliseInput } from './term';
import { cardProblems, mirrored } from './validate';
import { tidyWorth } from './worth';

export type Made =
  | { status: 'ok'; card: CardData }
  | { status: 'not_found'; suggestion: string | null }
  | { status: 'duplicate'; term: string };

/** What is happening to a card, and its photo once it is on this computer. */
export interface Progress { stage: 'read' | 'photo' | 'write'; photo?: string }

export interface CardJob extends Tongues {
  text: string;
  /** The sentence the word was met in. */
  context: string | null;
  /** The learner was asked about this word and says it is right. */
  sure: boolean;
  level: Cefr;
  /** Whether the learner already has a card for this word. */
  isKnown(term: string): boolean;
  onProgress(progress: Progress): void;
}

export async function makeCard(deps: Deps, job: CardJob): Promise<Made> {
  const key = normaliseInput(job.text);
  if (!key) return { status: 'not_found', suggestion: null };
  job.onProgress({ stage: 'read' });
  const plan = await planCard(deps, job, key);
  if (!plan.known) return { status: 'not_found', suggestion: plan.suggestion && dictionaryForm(plan.suggestion, job.learning) };
  const term = dictionaryForm(plan.term, job.learning);
  if (!term) throw new AppError('unavailable', 'the AI returned an empty word', 'bad_reply');
  if (job.isKnown(term)) return { status: 'duplicate', term };

  job.onProgress({ stage: 'photo' });
  // Both scenes are offered at once: asking again about the second one takes longer than looking at both.
  // A failed search is not a failed card: `pictureFor` goes on looking once the card is written.
  const photos = await findPhotos(deps, deps.photos, [...plan.queries, ...plan.backupQueries], 0, OFFERED).catch(() => []);
  const chosen = await choosePhoto(deps, aboutWord(term, plan.gloss, job.context), pickSystem, photos);
  job.onProgress({ stage: 'write' });
  // A failed download is no reason to lose a card.
  const saving = chosen ? keep(deps, chosen.photo) : null;
  void saving?.then((photo) => photo && job.onProgress({ stage: 'write', photo }));
  const written = await writeCard(deps, job, term, plan, chosen);
  const url = await saving;
  return { status: 'ok', card: chosen && url ? { ...written, image: imageOf(chosen.photo, url) } : written };
}

const imageOf = (photo: Photo, url: string): CardImage => ({ url, alt: altOf(photo), credit: creditOf(photo), page: photo.page });

/** The large photo, or its smaller copy when that does not arrive. */
const keep = (deps: Deps, photo: Photo): Promise<string | null> => deps.savePhoto(photo.largeUrl).catch(() => deps.savePhoto(photo.previewUrl)).catch(() => null);

/** Finds the picture of a card that has none: new searches on the best sites, then on all of them, and in the end a drawing. "no-site" when no site answered. */
export async function pictureFor(deps: Deps, { term, gloss, example, situations, learning }: CardData): Promise<{ image: CardImage; queries: string[] } | 'no-site'> {
  // A structure has no picture of its own, but the moment in which it is said has.
  const [moment] = situations;
  const scene = isFrame(term) && moment;
  const about = scene ? [tag('situation', moment.ask.target), tag('sentence', plain(moment.answer))].join('\n') : aboutWord(term, gloss, plain(example));
  const { result } = await ask(deps.ai, { job: 'photo', system: (scene ? sceneSystem : queriesSystem)(learning), content: [{ type: 'text', text: about }], toolName: 'photo_searches', schema: Queries, maxTokens: 500 }, (data) => parseWith(Queries, data));
  const { queries, emoji } = result.ok ? result.value : { queries: [gloss], emoji: [] };
  const image = await searchPicture(deps, { about, system: scene ? pickSceneSystem : pickSystem, queries, emoji, seed: term });
  return image === 'no-site' ? image : { image, queries };
}

/** The picture of a scene to talk in: the place, or people like the ones in it. */
export const pictureOfScene = (deps: Deps, { title, about, queries }: { title: string; about: string; queries: string[] }) =>
  searchPicture(deps, { about: tag('situation', about), system: pickSceneSystem, queries, emoji: [], seed: title });

export interface MomentSearch { situation: Situation; queries: string[]; emoji: string[] }
/** What to look for, for each of the situations, in one call. The learner may have changed the native text by hand, so that is the one that is sent. One that was not answered is missing. */
export async function searchesFor(deps: Deps, { learning }: { learning: CardData['learning'] }, situations: Situation[]): Promise<MomentSearch[]> {
  const text = tag('moments', situations.map((s, i) => `${i + 1}. ${s.ask.native} "${plain(s.answer)}"`).join('\n'));
  const { result } = await ask(deps.ai, { job: 'photo', system: momentsSystem(learning), content: [{ type: 'text', text }], toolName: 'moment_photos', schema: MomentSearches, maxTokens: 1500 }, (data) => parseWith(MomentSearches, data));
  const moments = result.ok ? result.value.moments : [];
  return situations.flatMap((situation, i) => {
    const found = moments.find((m) => m.number === i + 1);
    return found ? [{ situation, queries: found.queries, emoji: found.emoji }] : [];
  });
}

/** The picture of one situation. `seen` are the pages of photos the card already had. */
export const pictureOfMoment = (deps: Deps, { situation, queries, emoji }: MomentSearch, seen: string[]) =>
  searchPicture(deps, { about: [tag('situation', situation.ask.native), tag('sentence', plain(situation.answer))].join('\n'), system: pickSceneSystem, queries, emoji, seed: situation.ask.target, seen });

/** The best sites first, then all of them, and in the end a drawing. */
async function searchPicture(deps: Deps, { about, system, queries, emoji, seed, seen = [] }: { seen?: string[];  about: string; system: (sees: boolean) => string; queries: string[]; emoji: string[]; seed: string }): Promise<CardImage | 'no-site'> {
  let answered = false;
  for (const sites of [deps.photos, deps.morePhotos]) {
    if (!sites.length) continue;
    const photos = await findPhotos(deps, sites, queries, 0, OFFERED).catch(() => null);
    if (!photos) continue;
    answered = true;
    const chosen = await choosePhoto(deps, about, system, photos.filter((p) => !seen.includes(p.page)));
    const url = chosen && (await keep(deps, chosen.photo));
    if (url) return imageOf(chosen.photo, url);
  }
  // Without the internet it is better to look again later.
  return answered ? { url: deps.saveDrawing(draw(seed, emoji)), alt: '', credit: DRAWN, page: '' } : 'no-site';
}

async function planCard(deps: Deps, { learning, context, sure }: CardJob, key: string): Promise<Plan> {
  const text = [tag('word', key), ...(context ? [tag('context', context)] : []), ...(sure ? ['The learner checked this text and it is right, so known is true.'] : [])].join('\n');
  const parse = (data: unknown): Parsed<Plan> => {
    const parsed = parseWith(Plan, data);
    if (parsed.ok && sure && !parsed.value.known) return { ok: false, problems: ['The learner checked this text: known must be true.'] };
    if (parsed.ok && parsed.value.known && (!parsed.value.queries.length || !parsed.value.gloss))
      return { ok: false, problems: ['A known word needs a gloss and 3 photo queries.'] };
    return parsed;
  };
  const { result } = await ask(deps.ai, { job: 'photo', system: planSystem(learning), content: [{ type: 'text', text }], toolName: 'plan_card', schema: Plan, maxTokens: 1500 }, parse);
  if (!result.ok) throw new AppError('unavailable', 'the AI reply for the word was not usable', 'bad_reply');
  return result.value;
}

interface Chosen { photo: Photo; preview: { mediaType: string; base64: string } }

const aboutWord = (term: string, gloss: string, context: string | null) => [tag('word', term), tag('meaning', gloss), ...(context ? [tag('context', context)] : [])].join('\n');

async function choosePhoto(deps: Deps, about: string, system: (sees: boolean) => string, photos: Photo[]): Promise<Chosen | null> {
  if (!photos.length) return null;
  const sees = deps.sees('photo');
  const loaded = await Promise.all(photos.map((photo) => deps.preview(photo).then((preview) => ({ photo, preview }), () => null)));
  const candidates = loaded.filter((c) => c !== null);
  if (!candidates.length) return null;
  const content: Content[] = [{ type: 'text', text: about }];
  candidates.forEach((c, i) => content.push(...(sees ? [{ type: 'text' as const, text: `Photo ${i + 1}:` }, { type: 'image' as const, ...c.preview }] : [{ type: 'text' as const, text: `Photo ${i + 1}: ${tag('tags', c.photo.tags)}` }])));
  const { result } = await ask(deps.ai, { job: 'photo', system: system(sees), content, toolName: 'pick_photo', schema: Pick, maxTokens: 500 }, (data) => parseWith(Pick, data));
  return result.ok ? (candidates[result.value.choice - 1] ?? null) : null;
}

async function writeCard(deps: Deps, { learning, native, level }: CardJob, term: string, plan: Plan, photo: Chosen | null): Promise<CardData> {
  const content: Content[] = [{ type: 'text', text: [tag('word', term), tag('part_of_speech', plan.pos), tag('meaning', plan.gloss)].join('\n') }];
  const view = !photo ? 'none' : deps.sees('write') ? 'attached' : 'described';
  if (photo) content.push(view === 'attached' ? { type: 'image', ...photo.preview } : { type: 'text', text: tag('photo', photo.photo.tags) });
  const parse = (data: unknown): Parsed<CardData> => {
    const written = parseWith(Written, data);
    if (!written.ok) return written;
    const card = parseWith(CardData, { ...mirrored({ learning, native }, written.value), worth: tidyWorth(written.value.worth, term, learning), learning, native, term, level, pos: plan.pos, gloss: plan.gloss, image: null, queries: [...plan.queries, ...plan.backupQueries] });
    if (!card.ok) return card;
    const problems = [...cardProblems(card.value), ...kindProblems(card.value)];
    return problems.length ? { ok: false, problems } : card;
  };
  const { result } = await ask(deps.ai, { job: 'write', system: writeSystem(level, view, { learning, native }, translates(term, { learning, native })), content, toolName: 'write_card', schema: Written, maxTokens: 5000 }, parse);
  if (!result.ok) throw new AppError('unavailable', `the card stayed invalid: ${result.problems.join(' ')}`, 'bad_reply');
  return result.value;
}
