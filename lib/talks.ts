import { TALK_KINDS, type ProviderId, type TalkHome, type TalkIdeal, type TalkKind, type TalkRound, type TalkRow, type TalkScene, type TalkScore } from './contract';
import { pictureOfScene } from './core/card';
import type { Deps } from './core/deps';
import { AppError, isAppError, type Reason } from './core/errors';
import { gradeTalk } from './core/grade';
import { offerManners } from './core/manners';
import { answerLine, howToSay, idealTalk, reviewTalk, writeScenes, type How } from './core/talk';
import { pickWords } from './core/taste';
import type { Store } from './store';

/** Scenes written at once, and the fewest that wait before others are written. */
const STOCK: Record<TalkKind, { write: number; least: number }> = { chat: { write: 3, least: 2 }, tell: { write: 2, least: 1 }, write: { write: 2, least: 1 } };
const OFFERED = 10;
const FRAMES = 3;
/** Pictures looked for at once. */
const LOOKING = 3;
const REMEMBERED = 12;
const SHOWN = 100;
/** Scores in the little chart. */
const CHARTED = 12;
const IDEAL_MS = 150_000;
const SCORE_MS = 60_000;

/** What one's own text is called: its first words. */
const titleOf = (text: string) => { const words = text.trim().split(/\s+/); return words.slice(0, 6).join(' ').slice(0, 60) + (words.length > 6 ? ' …' : ''); };

/** Writes scenes in the background when few are left, plays the partner, and gives feedback. */
export function createTalks(store: Store, deps: () => Deps) {
  const { talks, stories, game } = store;
  const making = new Set<TalkKind>();
  /** By round: ideal conversations that are being written. */
  const ideals = new Map<string, Promise<TalkIdeal>>();
  const scores = new Map<string, Promise<TalkScore>>();
  let stopped: Reason | null = null;
  let looking = false;

  const findPhotos = async () => {
    if (looking) return;
    looking = true;
    const tried = new Set<string>();
    const look = async () => {
      for (let next = talks.withoutPhoto().find((t) => !tried.has(t.id)); next; next = talks.withoutPhoto().find((t) => !tried.has(t.id))) {
        tried.add(next.id);
        const { title, place, partner, queries } = next.scene;
        try {
          const image = await pictureOfScene(deps(), { title, about: [title, partner?.who, place].filter(Boolean).join('. '), queries });
          if (image === 'no-site') break;
          talks.addPhoto(next.id, image);
        } catch (error) {
          if (!isAppError(error)) console.error(error);
          else if (error.reason && error.reason !== 'bad_reply') break;
        }
      }
    };
    await Promise.all(Array.from({ length: LOOKING }, look));
    looking = false;
  };

  const write = async (kind: TalkKind, count: number, wish: string | null, signal?: AbortSignal, instead = false): Promise<string[]> => {
    const { learning, native } = store.settings();
    const learner = { learning, native, level: store.levelIn(learning) };
    const before = talks.before(kind, REMEMBERED);
    const [last] = before;
    const words = pickWords(stories.candidates(), { now: Date.now(), size: OFFERED, frames: FRAMES, recent: { terms: before.slice(0, 3).flatMap((b) => b.words), at: last?.at ?? 0 } })
      .map(({ cardId, term, gloss, native: meaning }) => ({ cardId, term, gloss, native: meaning }));
    const scenes = await writeScenes(deps().ai, { ...learner, kind, count, words, slips: talks.recent(6), before: before.map((b) => b.title), manners: kind === 'chat' ? offerManners(count, before.map((b) => b.manner)) : [], likes: stories.chosen()?.likes ?? '', wish }, signal);
    if (instead) talks.clear(kind);
    const ids = talks.add({ ...learner, kind, own: wish !== null }, scenes);
    void findPhotos();
    return ids;
  };
  const make = (kind: TalkKind, instead = false) => {
    if (making.has(kind)) return;
    making.add(kind);
    stopped = null;
    void write(kind, STOCK[kind].write, null, undefined, instead).catch((error: unknown) => {
      if (!isAppError(error)) console.error(error);
      stopped = (isAppError(error) && error.reason) || 'other';
    }).finally(() => making.delete(kind));
  };

  /** What the partner should give a chance to say: the repairs of the rounds before. */
  const toUse = (rounds: TalkRound[]) => [...new Set(rounds.flatMap((r) => r.review?.fixes ?? []).map((f) => f.to))].slice(-6);
  const openRound = (talk: TalkRow): TalkRound => {
    const round = talk.rounds.at(-1);
    if (!round || round.doneAt !== null) throw new AppError('bad_request', 'This one is over. Start it again.');
    return round;
  };

  const state = (provider: ProviderId): TalkHome => ({
    ready: talks.ready(), done: talks.done(SHOWN), scores: talks.scores(CHARTED), making: [...making], slips: talks.slipCount(), habits: talks.habits(), stopped: stopped ? { reason: stopped, provider } : null,
  });
  return {
    state,
    /** Safe to call at any time: writes only the kinds of which few are left. After a failure it waits until it is asked `again`. */
    fill(again = false) {
      if (stopped && !again) return;
      const ready = talks.ready();
      for (const kind of TALK_KINDS) if (ready.filter((t) => t.kind === kind && !t.own).length < STOCK[kind].least) make(kind);
      void findPhotos();
    },
    /** Other ideas in the place of the ones nobody began, which stay until the new ones are there. */
    others(kind: TalkKind) {
      make(kind, true);
    },
    /** A scene from the learner's own idea. */
    async wish(kind: TalkKind, wish: string, signal?: AbortSignal): Promise<string> {
      const [id] = await write(kind, 1, wish, signal);
      if (!id) throw new AppError('unavailable', 'no scene was written', 'bad_reply');
      return id;
    },
    /** A page to write anything on. */
    blank(): string {
      const open = talks.blank();
      if (open) return open;
      const { learning, native } = store.settings();
      const scene: TalkScene = { title: 'My own text', place: '', partner: null, goals: [], opener: '', plan: '', ideas: [], words: [], queries: [], image: null };
      return talks.add({ learning, native, level: store.levelIn(learning), kind: 'write', own: true }, [scene])[0] ?? '';
    },
    /** One line of the learner and the answer to it. `at` is its place, so a line can be said anew. Nothing is kept when the AI fails. */
    async say(id: string, { at, text, aloud, raw }: { at: number; text: string; aloud: boolean; raw?: string | undefined }, signal?: AbortSignal): Promise<TalkRound> {
      const talk = talks.get(id);
      const round = openRound(talk);
      const kept = round.turns.slice(0, at);
      if (kept.length !== at || kept.at(-1)?.by === 'me') throw new AppError('bad_request', 'This conversation went on somewhere else. Load the page again.');
      const spoken = { by: 'me' as const, text, aloud, ...(raw && raw !== text && { raw }) };
      const turns = [...kept, spoken];
      const { say, reached, over, ideas, heard } = await answerLine(deps().ai, { ...talk, turns, toUse: talk.rounds.length > 1 ? toUse(talk.rounds) : null }, signal);
      const next = { ...round, turns: [...kept, heard ? { ...spoken, text: heard, raw: raw ?? text } : spoken, { by: 'them' as const, text: say }], reached: [...new Set([...(at === round.turns.length ? round.reached : []), ...reached])].sort((a, b) => a - b), over, ideas };
      talks.saveRound(round.id, next);
      if (aloud && at === round.turns.length) game.count('aloud');
      return next;
    },
    /** Ends a round. `text` is the talk or the text; a conversation is there already. Without `check` it only counts as done. */
    async finish(id: string, { text, seconds, check, aloud }: { text: string | null; seconds: number; check: boolean; aloud: boolean }, signal?: AbortSignal): Promise<TalkRound> {
      const talk = talks.get(id);
      const round = openRound(talk);
      const turns = text === null ? round.turns : [{ by: 'me' as const, text, aloud }];
      if (!turns.some((t) => t.by === 'me')) throw new AppError('bad_request', 'There is nothing to look at yet.');
      const marked = { ...talk, turns, reached: talk.kind === 'chat' ? round.reached : null, seconds };
      // The feedback does not wait for a score that fails: the page asks for it again.
      const [review, score] = check ? await Promise.all([reviewTalk(deps().ai, { ...talk, turns }, signal), gradeTalk(deps().ai, marked, signal).catch(() => undefined)]) : [null];
      talks.saveRound(round.id, { ...round, turns, seconds, reached: review && talk.kind !== 'chat' ? review.goals : round.reached });
      talks.finish(talk, round.id, review && { ...review, ...(score && { score }) });
      if (!talk.scene.place && text && round.number === 1) talks.rename(id, titleOf(text));
      if (aloud && talk.kind === 'tell') game.count('aloud');
      return talks.get(id).rounds.find((r) => r.id === round.id) ?? round;
    },
    /** The conversation of a finished round as it should have gone. It is written once, also when the page is left meanwhile. */
    ideal(id: string, roundId: string): Promise<TalkIdeal> {
      const talk = talks.get(id);
      const round = talk.rounds.find((r) => r.id === roundId);
      if (!round?.review || talk.kind !== 'chat') throw new AppError('bad_request', 'This one has no feedback to build on.');
      if (round.review.ideal) return Promise.resolve(round.review.ideal);
      const writing = ideals.get(roundId) ?? idealTalk(deps().ai, { ...talk, turns: round.turns }, AbortSignal.timeout(IDEAL_MS))
        .then((ideal) => { talks.addIdeal(roundId, ideal); return ideal; }).finally(() => ideals.delete(roundId));
      ideals.set(roundId, writing);
      return writing;
    },
    /** The score of a round that has feedback and no score yet: one from before there were scores, or one that failed. */
    score(id: string, roundId: string): Promise<TalkScore> {
      const talk = talks.get(id);
      const round = talk.rounds.find((r) => r.id === roundId);
      if (!round?.review) throw new AppError('bad_request', 'This one has no feedback to mark.');
      if (round.review.score) return Promise.resolve(round.review.score);
      const marking = scores.get(roundId) ?? gradeTalk(deps().ai, { ...talk, turns: round.turns, reached: round.reached, seconds: round.seconds }, AbortSignal.timeout(SCORE_MS))
        .then((score) => { talks.addScore(roundId, score); return score; }).finally(() => scores.delete(roundId));
      scores.set(roundId, marking);
      return marking;
    },
    how(meaning: string, talkId: string, signal?: AbortSignal): Promise<How> {
      const talk = talks.get(talkId);
      const last = talk.rounds.at(-1)?.turns.at(-1);
      return howToSay(deps().ai, talk, meaning, [talk.scene.place, last?.by === 'them' ? last.text : talk.scene.opener].filter(Boolean).join(' '), signal);
    },
  };
}
