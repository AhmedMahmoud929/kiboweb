// Types shared by the server and the pages.
import { MOST_CARDS } from './core/limits';
import { z } from 'zod';
import type { Reason } from './core/errors';
import { LEARNING, NATIVE, type Learning, type Native } from './languages';

export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Cefr = (typeof CEFR)[number];

/** Room for a whole short sentence: people learn those as one piece too. */
export const MAX_TERM = 120;
export const MAX_CONTEXT = 200;
export const MAX_ANSWER = 300;
export const MAX_WORDS = 50;

/** The same text in the language that explains and in the one being learned. */
export const Bi = z.object({ native: z.string().min(1), target: z.string().min(1) });
/** A sentence with the studied word between asterisks: "We had to *postpone* the trip." A structure has one marked part for each of its fixed parts. */
export const Marked = z.string().regex(/^[^*]*(?:\*[^*]+\*[^*]*)+$/, 'the studied word between asterisks: *word*');
/** A word the learner may be missing for a task, never the studied word itself. */
export const HelpWord = z.object({ target: z.string().min(1).max(40), native: z.string().min(1).max(60) });
export type HelpWord = z.infer<typeof HelpWord>;
export const CardImage = z.object({ url: z.string(), alt: z.string(), credit: z.string(), page: z.string(),
  /** The learner chose it, so nothing takes its place. */
  own: z.boolean().optional() });
export type CardImage = z.infer<typeof CardImage>;
/**
 * What a card asks for. A moment is a scene to speak in, for how people talk. Not every word lives there: something that happened is told,
 * a formal word is written, and a sentence is translated when its exact meaning matters.
 */
export const PROMPT_KINDS = ['moment', 'tell', 'write', 'translate'] as const;
export const PromptKind = z.enum(PROMPT_KINDS);
export type PromptKind = z.infer<typeof PromptKind>;
/** `ask` tells the moment. `task` is its last line, in the native language, which says what to do: "قول لمديرك." */
export const Situation = z.object({
  /** Missing on those written before 30 December 2026 and on structures: they are moments. */
  kind: PromptKind.optional(), ask: Bi, task: z.string().min(1).max(80), answer: Marked, words: z.array(HelpWord).min(2).max(4),
  /** What to draw for this moment when there is no photo. */
  emoji: z.array(z.string()).optional(),
  /** Its own picture. The first situations have none: they came with the picture of the card. */
  image: CardImage.optional() });
export type Situation = z.infer<typeof Situation>;

export const WORD_TYPES = ['noun', 'verb', 'phrasal verb', 'adjective', 'adverb', 'connector', 'idiom', 'phrase', 'other'] as const;
export const WORD_TOPICS = ['daily life', 'people', 'feelings', 'health', 'food', 'home', 'travel', 'work', 'money', 'study', 'technology', 'nature', 'culture', 'society', 'ideas'] as const;
export const REGISTERS = ['informal', 'neutral', 'formal'] as const;
export const COMMON = ['very common', 'common', 'less common', 'rare'] as const;
/** What is known about a word. It is not on the card: Progress counts with it and My words filters by it. */
export const WordFacts = z.object({
  type: z.enum(WORD_TYPES),
  /** The level at which learners usually meet this meaning. The level of the card is the learner's. */
  cefr: z.enum(CEFR),
  topic: z.enum(WORD_TOPICS),
  register: z.enum(REGISTERS),
  common: z.enum(COMMON),
  /** Related words: "decision", "decisive". */
  family: z.array(z.string().min(1).max(40)).max(5),
});
export type WordFacts = z.infer<typeof WordFacts>;

/** Whether a new word is worth a card: people say it, it is enough to understand it, or it is better left alone. */
export const Worth = z.object({
  verdict: z.enum(['learn', 'understand', 'skip']),
  /** The reason, in the language that explains. */
  why: z.string().min(1).max(200),
  /** What people say instead, in the learned language. */
  instead: z.string().min(1).max(60).nullable(),
});
export type Worth = z.infer<typeof Worth>;

/** The expression a tapped word stands in: "be over a cold" around "cold". */
export const Phrase = z.object({ term: z.string().min(1).max(MAX_TERM), meaning: z.string().min(1).max(120) });
export type Phrase = z.infer<typeof Phrase>;
/** A reusable structure a tapped word belongs to: "The thing about [topic] is that [what you think]". `gloss` says in English what it does. */
export const Around = z.object({ frame: z.string().min(3).max(MAX_TERM), meaning: z.string().min(1).max(160), gloss: z.string().min(1).max(80) });
export type Around = z.infer<typeof Around>;

export const CardData = z.object({
  /** Fixed when the card is made, so it stays readable after the settings change. */
  learning: z.enum(LEARNING),
  native: z.enum(NATIVE),
  /** A word or phrase, or a structure with its slots in brackets: "[something] comes down to [something]". */
  term: z.string(),
  ipa: z.string(),
  pos: z.string(),
  /** A short English label of the meaning, to tell two meanings of one word apart. */
  gloss: z.string(),
  level: z.enum(CEFR),
  short: Bi,
  meaning: Bi,
  example: Marked,
  phrases: z.array(z.string()).max(3),
  tip: z.string().nullable(),
  situations: z.array(Situation).length(3),
  image: CardImage.nullable(),
  /** Photo searches, kept for "find another". */
  queries: z.array(z.string()),
  /** What the card said in the learner's own language, when it is now explained in the one being learned. */
  home: z.object({ native: z.enum(NATIVE), short: z.string(), meaning: z.string(), situations: z.array(z.string()) }).nullish(),
  /** Missing on cards made before 26 December 2026 until they are looked up. */
  facts: WordFacts.nullish(),
  /** Told while a new card is checked. Missing on cards made before 28 December 2026. */
  worth: Worth.nullish(),
});
export type CardData = z.infer<typeof CardData>;

/** A piece of the learner's sentence laid over its repair: `cut` was wrong, `added` takes its place. */
export const Part = z.object({ t: z.string(), k: z.enum(['plain', 'cut', 'added']) });
export type Part = z.infer<typeof Part>;
/** One correction: what they said, what to say, and why in one line. */
export const CheckPoint = z.object({ from: z.string(), to: z.string(), why: z.string() });
export type CheckPoint = z.infer<typeof CheckPoint>;
/** A word that the microphone most likely wrote for another one that was said. */
export const Heard = z.object({ from: z.string().min(1), to: z.string().min(1) });
export type Heard = z.infer<typeof Heard>;
export const NativeWay = z.object({ say: z.string(), note: z.string() });
export type NativeWay = z.infer<typeof NativeWay>;
/** More corrections than this at once are too much to learn from. */
export const MAX_POINTS = 3;
export const CheckResult = z.object({
  verdict: z.enum(['correct', 'fix']),
  said: z.array(Part),
  /** Their own sentence repaired. */
  better: z.string(),
  points: z.array(CheckPoint).max(MAX_POINTS),
  /** A right sentence without the card's word: how that word differs from what they said. */
  otherWord: z.string().nullable(),
  /** Not mistakes: `said` and `better` have the words that were meant. */
  heard: z.array(Heard).optional(),
  /** The whole message as a native speaker would say it, and what makes it better. Missing when it could not be used. */
  native: NativeWay.optional(),
});
export type CheckResult = z.infer<typeof CheckResult>;

export const MAX_QUESTION = 500;
/** How much of a chat about a card is sent along with a new question. */
export const ASK_MEMORY = 12;
/** An answer to a question about a card, with sentences that show it. */
export const Tutored = z.object({
  reply: z.string().trim().min(1).max(1500),
  examples: z.array(z.object({ text: z.string().trim().min(1).max(200), meaning: z.string().trim().max(240) })).max(3),
});
export type Tutored = z.infer<typeof Tutored>;
export const AskTurn = z.object({ by: z.enum(['me', 'tutor']), text: z.string().max(2000) });
export type AskTurn = z.infer<typeof AskTurn>;

export const RATINGS = ['again', 'hard', 'good', 'easy'] as const;
export type Rating = (typeof RATINGS)[number];

export const RATING_NAMES: Record<Rating, string> = { again: 'Forgot', hard: 'Hard', good: 'Medium', easy: 'Easy' };
/** Right answers in a row, without "Hard", after which a card gets new situations. */
export const EASY_AFTER = 3;
/** When a card would come back, as a time, for each way to grade it. */
export type Next = Record<Rating, number>;

/** The longest text to take structures from: about half an hour of talking. */
export const MAX_TEXT = 40_000;
export const MIN_TEXT_WORDS = 15;
/** Right sentences of one's own that make a structure "owned". */
export const OWNED = 2;
/** What a structure teaches beyond its card. `native` texts are in the language that explains. */
export const Lesson = z.object({
  card: CardData,
  /** The sentence of the text it was found in. */
  line: z.string(),
  when: z.string(),
  how: z.string(),
  /** A usual mistake. */
  trap: z.object({ wrong: z.string(), right: z.string(), why: z.string() }).nullable(),
  examples: z.array(Marked).length(2),
  /** Another way to say it, for later. */
  levelUp: z.string().nullable(),
  /** Beginnings to finish. */
  starts: z.array(z.string()).length(2),
  /** The level at which learners usually begin to use it, and whether it deserves the time. Missing on lessons from before 30 December 2026 until they are judged. */
  cefr: z.enum(CEFR).nullish(),
  worth: Worth.nullish(),
});
export type Lesson = z.infer<typeof Lesson>;
export interface StructureRow {
  id: string;
  textId: string;
  frame: string;
  /** The sentence of the text, with the fixed words marked when they are in it as they are. */
  line: string;
  status: 'waiting' | 'writing' | 'ready' | 'failed';
  lesson: Lesson | null;
  /** Right sentences of one's own so far. */
  right: number;
  best: string | null;
  /** Its card, once added. */
  cardId: string | null;
}
/** The YouTube video a text comes from. `title` is empty when YouTube didn't tell it; `cues` are its captions with their times, in seconds. */
export const YouTubeVideo = z.object({
  id: z.string().regex(/^[\w-]{11}$/),
  title: z.string().max(300),
  cues: z.array(z.object({ from: z.number().min(0), to: z.number().min(0), text: z.string().max(2000) })).max(20_000),
});
/** The same for an episode of the library, which can also be audio. */
export const Video = YouTubeVideo.extend({ id: z.string().regex(/^[\w-]{11,40}$/), audio: z.union([z.url(), z.string().regex(/^\/api\/studio\/[\da-f-]{36}\/sound$/)]).optional() });
export type Video = z.infer<typeof Video>;
/** The part of a video, or of audio, where something is said. */
export interface Moment { video: string; audio?: string; from: number; to: number }
export interface TextRow {
  id: string;
  learning: Learning;
  title: string;
  level: Cefr | null;
  text: string;
  status: 'waiting' | 'reading' | 'ready' | 'failed';
  createdAt: number;
  /** Structures of this text that the learner already had. */
  known: string[];
  video: Video | null;
}
/** What the page of one text follows. */
export interface TextState { text: Omit<TextRow, 'video'> & { video: string | null }; /** By structure: where it was said. */ moments: Record<string, Moment>; structures: StructureRow[]; busy: boolean; /** Pictures or verdicts are still on their way. */ looking: boolean; stopped: { reason: Reason; provider: ProviderId } | null }
/** Finishing a sentence that was begun, or saying one's own in a situation. */
export const PRACTICE = ['finish', 'say'] as const;
export type PracticeStep = (typeof PRACTICE)[number];

export const GENRES = ['mystery', 'funny', 'thriller', 'adventure', 'drama', 'scifi', 'fantasy', 'everyday'] as const;
export type Genre = (typeof GENRES)[number];
export const LENGTHS = ['short', 'medium', 'long'] as const;
export const SHAPES = ['single', 'chapters', 'mix'] as const;
export const MAX_LIKES = 160;
/** How the learner likes their stories. */
export const StoryTaste = z.object({
  genres: z.array(z.enum(GENRES)).min(1),
  length: z.enum(LENGTHS),
  /** Stories that end the same day, stories in chapters, or both in turn. */
  shape: z.enum(SHAPES),
  likes: z.string().trim().max(MAX_LIKES),
});
export type StoryTaste = z.infer<typeof StoryTaste>;
/** A word or structure of the learner that a chapter was written around. */
export const StoryWord = z.object({ cardId: z.string().nullable(), term: z.string(), gloss: z.string(), native: z.string() });
export type StoryWord = z.infer<typeof StoryWord>;
export const Choice = z.object({ ask: z.string(), options: z.array(z.string()).length(3), right: z.number().int().min(0).max(2), why: z.string() });
export type Choice = z.infer<typeof Choice>;
export const Chapter = z.object({
  heading: z.string(),
  /** Its words are between asterisks. */
  paragraphs: z.array(z.string()).min(1),
  /** One line that makes someone want to read it. */
  teaser: z.string(),
  /** The words that are really in it. */
  words: z.array(StoryWord),
  choices: z.array(Choice).min(1),
  /** What happened, in order. */
  events: z.array(z.string()).length(4),
  /** A question without a wrong answer. */
  talk: z.string(),
});
export type Chapter = z.infer<typeof Chapter>;
export interface ChapterRow { id: string; storyId: string; number: number; data: Chapter; createdAt: number; readAt: number | null; /** Right answers of the last time, out of how many. */ score: { right: number; of: number } | null }
export interface StoryRow { id: string; learning: Learning; native: Native; level: Cefr; title: string; genre: Genre; /** How many chapters it will have. */ total: number; /** The address of its own cover. Null when it has none, or not yet. */ cover: string | null; chapters: ChapterRow[] }
/** Where the library's episodes come from. */
export const SOURCES = ['bbc', 'teded', 'listening', 'shows', 'slowgerman', 'immer', 'sprechen', 'escargot', 'coach', 'coachplus', 'principiante', 'onair', 'fluent', 'haberler'] as const;
export type SourceId = (typeof SOURCES)[number];
export const TOPICS = ['language', 'mind', 'health', 'food', 'nature', 'science', 'tech', 'money', 'people', 'history', 'arts', 'riddles'] as const;
export type Topic = (typeof TOPICS)[number];
/** The TV shows and cartoons whose official YouTube videos are in the English library. */
export const SERIES = ['friends', 'adventure', 'peppa', 'bluey'] as const;
export type SeriesId = (typeof SERIES)[number];
/** What is asked after an episode, and what is worth learning from it. */
/** Where an episode answers a question: the first and last line of each part of the answer, and why that is the answer. */
export const Whereabouts = z.object({ spots: z.array(z.object({ first: z.number().int().min(0), last: z.number().int().min(0) })).min(1), explained: z.string() });
export type Whereabouts = z.infer<typeof Whereabouts>;
export const EpisodeQuiz = z.object({
  level: z.enum(CEFR), choices: z.array(Choice).min(1), events: z.array(z.string()).length(4), talk: z.string(),
  words: z.array(z.object({ term: z.string(), gloss: z.string(), native: z.string(), line: z.string() })),
  /** By question, the number of a choice or "order". Each is looked for once, when the learner doesn't know the answer. */
  where: z.record(z.string(), Whereabouts).optional(),
});
export type EpisodeQuiz = z.infer<typeof EpisodeQuiz>;
/** `id` is that of its video, or made from what its feed calls it. `at` is the second the learner stopped at. */
export interface Episode {
  id: string; source: SourceId; title: string; name: string; speaker: string | null; topic: Topic | null; series: SeriesId | null; seconds: number; about: string; page: string | null;
  /** Null for a video. */
  audio: string | null;
  /** Always one: of the video, of the episode, or drawn. */
  image: string;
  /** Where its text or its times are. */
  script: string | null;
  /** What is said, a sentence a line. Null until it was fetched. A pasted transcript can be without times. */
  lines: Video['cues'] | null;
  quiz: EpisodeQuiz | null; at: number; openedAt: number | null; watchedAt: number | null; score: ChapterRow['score']; textId: string | null;
  /** Kept for later. */
  saved: boolean;
  /** Sentences to come back to, by their place. */
  stars: number[];
}
/** An episode among the others. `mine` counts the learner's words in it, and is null while its text was not read. */
export type EpisodeCard = Pick<Episode, 'id' | 'source' | 'name' | 'speaker' | 'topic' | 'series' | 'seconds' | 'image' | 'at' | 'saved'> & { state: 'new' | 'started' | 'watched'; score: ChapterRow['score']; mine: number | null; watchedAt: number | null; /** Null when it was never opened. */ took: Took | null };
/** Said after the speaker: nothing yet, some sentences, or as good as all. The learner can also mark it by hand. */
export type Shadowed = 'no' | 'some' | 'done';
/** What the learner did with an episode, in short. */
export interface Took { /** The words that were added from it. */ words: string[]; /** How many structures were found in it. */ structures: number; shadowed: Shadowed }
/** A word that was added from an episode. Without a meaning while its card is being made. */
export interface TakenWord { id: string; term: string; meaning: string | null; native: Native; status: 'making' | 'draft' | 'active'; strength: Strength; facts: WordFacts | null }
/** The page about what the learner did with one episode. */
export interface EpisodeRecord {
  episode: EpisodeCard;
  words: TakenWord[];
  /** Null when its structures were never looked for. */
  textId: string | null;
  /** They are being looked for now. */
  reading: boolean;
  structures: Pick<StructureRow, 'id' | 'frame' | 'line' | 'right' | 'cardId'>[];
  /** Sentences said after the speaker, out of how many. */
  said: number; lines: number;
  stars: string[];
}
export const SHOWN = ['all', 'new', 'watched', 'saved'] as const;
export interface EpisodeFilter { source: SourceId | null; topic: Topic | null; series: SeriesId | null; show: (typeof SHOWN)[number]; q: string; from: number }
export interface EpisodeList { total: number; episodes: EpisodeCard[] }
/** What the library shows first. */
export interface LibraryState { /** `getting` while the lists arrive for the first time. */ state: 'getting' | 'ready' | 'failed'; /** The ones in the language being learned. */ sources: SourceId[]; total: number; /** Whether the titles are sorted into topics. */ topics: boolean; /** The shows that have videos here. */ series: SeriesId[]; going: EpisodeCard[]; /** The last ones finished. */ finished: EpisodeCard[]; /** How many were finished. */ done: number; picks: (EpisodeCard & { why: string })[] }
/** What the page of one episode follows. */
export interface EpisodeState { episode: Omit<Episode, 'quiz'>; quiz: EpisodeQuiz | null; /** The learner's words in it. */ mine: StoryWord[]; shadowed: Shadowed; text: 'getting' | 'ready' | 'refused'; writing: boolean; stopped: { reason: Reason; provider: ProviderId } | null }

/** The files of a song: as it was brought, and the voice alone. */
export type SongFile = 'sound' | 'voice';
/** A song in the Studio. It is a file the learner brought, or a video on YouTube, which always has its music. */
export interface SongCard {
  id: string; learning: Learning; title: string; artist: string; seconds: number; video: string | null;
  /** The type of each file, null when it isn't there. */
  sound: string | null; voice: string | null;
  cover: string | null; at: number; openedAt: number | null;
}
export interface Song extends SongCard { /** A line of the lyrics each. */ lines: Video['cues'] | null; /** Seconds the lyrics come later than written. */ shift: number; stars: number[]; textId: string | null }
/** Lyrics that were found for a song. `text` has the times in it when it is `timed`. */
export interface Lyrics { id: number; title: string; artist: string; album: string; seconds: number; timed: boolean; text: string }
/** An album or a single a song is on, by its ids at MusicBrainz. */
export interface CoverFound { release: string; group: string; title: string; year: string }
/** The network that finds the voice, fetched once. Sizes are in bytes. */
export interface EngineState { state: 'none' | 'getting' | 'ready' | 'failed'; done: number; all: number }

/** What Today shows. `next` is the chapter to read; without one, today's was read. */
export interface StoryToday {
  /** `off` until there is enough to write from; `found` when it was just unlocked and not set up. */
  state: 'off' | 'found' | 'few' | 'idle' | 'writing' | 'ready' | 'read';
  /** Whether the unlocking was celebrated. */
  seen: boolean;
  story: (Pick<StoryRow, 'id' | 'title' | 'genre' | 'total' | 'cover'> & { chapter: Pick<ChapterRow, 'id' | 'number'> & { teaser: string; minutes: number }; /** Its cover is being drawn now. */ drawing: boolean; /** Chapters still to come. */ more: number }) | null;
  stopped: { reason: Reason; provider: ProviderId } | null;
}

/** The three things the AI does; each has its own provider and model in Settings. */
export const JOBS = ['write', 'check', 'photo'] as const;
export type Job = (typeof JOBS)[number];
export const PROVIDERS = ['claude-code', 'codex', 'grok', 'antigravity', 'anthropic', 'openai', 'gemini', 'xai', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDERS)[number];
export const JobSetting = z.object({ provider: z.enum(PROVIDERS), model: z.string().trim().max(100).regex(/^\w[\w./:@[\]-]*$/) });
export type JobSetting = z.infer<typeof JobSetting>;

export const VOICES = ['slow', 'normal', 'fast'] as const;
export type Voice = (typeof VOICES)[number];

/** The longest daily plan, in minutes. */
export const MAX_DAILY = 600;
export const Settings = z.object({
  jobs: z.object({ write: JobSetting, check: JobSetting, photo: JobSetting }),
  learning: z.enum(LEARNING),
  native: z.enum(NATIVE),
  /** The learner's own language: the same as `native`, or what is one click away when the learned language explains itself. */
  home: z.enum(NATIVE),
  level: z.enum(CEFR),
  goal: z.enum(CEFR),
  goalHours: z.number().int().min(1).max(5000),
  /** Minutes studied for goals that were already reached. They no longer count. */
  minutesBefore: z.number().min(0),
  /** The plan for a day. The streak asks for less: see lib/core/streak.ts. */
  dailyMinutes: z.number().int().min(1).max(MAX_DAILY),
  /** The most cards a day brings, for each language. See lib/core/limits.ts. */
  newPerDay: z.number().int().min(0).max(MOST_CARDS),
  reviewsPerDay: z.number().int().min(0).max(MOST_CARDS),
  voice: z.enum(VOICES),
  /** A chime with a new badge. */
  sounds: z.boolean(),
});
export type Settings = z.infer<typeof Settings>;

/** What the AI used on one day, for one kind of call to one model. */
export interface UsageRow {
  day: number;
  provider: ProviderId;
  model: string;
  tool: string;
  calls: number;
  /** Calls for which the provider did not say how many tokens it used. */
  silent: number;
  input: number;
  output: number;
  /** In dollars, only where the provider names a price that is really paid. */
  cost: number | null;
}
export interface Usage { since: number; today: number; rows: UsageRow[] }

export const ACTIVITIES = ['watching', 'reading', 'lesson', 'speaking'] as const;
export type Activity = (typeof ACTIVITIES)[number];
/** What the site counts by itself: time on its pages, and time an episode of the library was playing. */
export type Counted = 'site' | 'library';

export const SETUP_STEPS = ['intro', 'languages', 'level', 'plan', 'ai', 'photos', 'words', 'done'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** A language being learned, with what belongs to it. */
export interface Profile extends Pick<Settings, 'learning' | 'native' | 'home' | 'level' | 'goal' | 'goalHours'> { /** The one the pages show. */ now: boolean; words: number; texts: number; stories: number; /** Talks that were begun. */ talks: number; /** Studied so far. */ minutes: number }

export const STRENGTHS = ['new', 'learning', 'known'] as const;
export type Strength = (typeof STRENGTHS)[number];
/** Something the learner said in a review. `better` is its repair, when it needed one. */
export interface Said { at: number; answer: string; better: string | null }
/** Something that was begun and is worth going on with. `left` says how much is left. */
export interface NextStep { kind: 'story' | 'structure' | 'lesson' | 'episode' | 'talk'; title: string; left: string; href: string; image: string | null }

export type CardStatus = 'queued' | 'making' | 'draft' | 'active' | 'failed';
export type CardError = 'not_found' | 'duplicate' | 'unavailable';
export interface CardRow {
  id: string;
  input: string;
  context: string | null;
  status: CardStatus;
  /** The learner says the word is right, although the AI did not know it. */
  sure: boolean;
  error: CardError | null;
  /** The word they probably meant (not_found) or already have (duplicate). */
  detail: string | null;
  data: CardData | null;
  learning: Learning;
  due: number;
  reps: number;
  lapses: number;
  /** How well it is remembered: `known` once it waits three weeks or longer. */
  strength: Strength;
  /** Left out of the reviews by the learner, who knows it. */
  paused: boolean;
  createdAt: number;
}

/** What Anki counts apart: never reviewed, forgotten the last time, and the other reviews. */
export type Kind = 'new' | 'learn' | 'due';
export interface QueueItem {
  id: string;
  data: CardData;
  /** Which of the three situations to ask. */
  situation: number;
  /** The word is hidden and has to be recalled. */
  hidden: boolean;
  /** This situation was written after the old ones became easy, and was not asked yet. */
  fresh: boolean;
  kind: Kind;
  next: Next;
}

/** One line on the page that follows cards being made. */
export interface BatchCard { id: string; input: string; learning: Learning; status: Exclude<CardStatus, 'active'>; stage: 'read' | 'photo' | 'write' | null; /** Shown as soon as it is found, before the card is written. */ photo: string | null; error: CardError | null; detail: string | null; /** The learner's card for the word in `detail`. */ owned: string | null; /** Whether they already have what people say instead of this word. */ have: boolean; data: CardData | null }
export interface Batch {
  cards: BatchCard[];
  /** Why the AI stopped answering; the waiting cards stay where they are. */
  stopped: { reason: Reason; provider: ProviderId } | null;
  secondsLeft: number | null;
  photos: PhotoSearch;
  /** Words added and not reviewed yet: they are purple in every text. */
  fresh: string[];
  notes: Note[];
}
/** A word written down during the day. No card is made until the learner asks for it. */
export interface Note { id: string; text: string; at: number; /** The learner's card for this word, also one still being made. */ have: string | null }
/** The search for the photos of finished cards that have none. It starts by itself. */
export interface PhotoSearch {
  /** Cards without a picture now. */
  missing: number;
  /** Cards with a drawing in place of a photo. */
  drawn: number;
  /** Of the last search: how many cards it was for, are left, and got a photo. */
  total: number;
  left: number;
  found: number;
  /** Of these, how many got a drawing. */
  drew: number;
  /** Why it stopped before the end. */
  problem: { title: string; fix: string } | null;
}

/** Playing a scene with someone, talking alone against the clock, or writing. */
export const TALK_KINDS = ['chat', 'tell', 'write'] as const;
export type TalkKind = (typeof TALK_KINDS)[number];
/** The longest single line of a conversation, and the longest talk or text. */
export const MAX_LINE = 600;
export const MAX_PIECE = 4000;
export const MAX_WISH = 400;
export const SLIP_KINDS = ['tense', 'verb form', 'article', 'preposition', 'word order', 'word choice', 'missing word', 'plural', 'pronoun', 'other'] as const;
export type SlipKind = (typeof SLIP_KINDS)[number];
/** Something the learner could say next: the idea in the language that explains, and how it could begin. */
export const TalkIdea = z.object({ native: z.string(), start: z.string() });
export type TalkIdea = z.infer<typeof TalkIdea>;
export const TalkScene = z.object({
  title: z.string(),
  /** In the language that explains: where they are and what they want. */
  place: z.string(),
  /** Who they talk or write to. Talking alone has nobody. */
  partner: z.object({ name: z.string(), who: z.string(), /** Which voice reads their lines. */ voice: z.enum(['woman', 'man']).optional() }).nullable(),
  /** How the partner talks, one of MANNERS. Scenes from before have none. */
  manner: z.string().optional(),
  /** In the language that explains: what to get done, or what to mention. */
  goals: z.array(z.string()),
  /** What the partner says first, the question to talk about, or the message to answer. */
  opener: z.string(),
  /** Known only to the one who plays the partner. */
  plan: z.string(),
  ideas: z.array(TalkIdea),
  /** The learner's own words that fit here. */
  words: z.array(StoryWord),
  queries: z.array(z.string()),
  image: CardImage.nullable(),
});
export type TalkScene = z.infer<typeof TalkScene>;
export const TalkTurn = z.object({ by: z.enum(['me', 'them']), text: z.string(), aloud: z.boolean().optional(), /** A spoken line as the browser wrote it, when that was different. */ raw: z.string().optional() });
export type TalkTurn = z.infer<typeof TalkTurn>;
/** One mistake, with the sentence it was in. `id` is its place among the sentences to say right. */
export const TalkFix = z.object({ id: z.string(), kind: z.enum(SLIP_KINDS), said: z.string(), better: z.string(), from: z.string(), to: z.string(), why: z.string() });
export type TalkFix = z.infer<typeof TalkFix>;
/** The same conversation as it should have gone, to compare with what was said. */
export const TalkIdeal = z.object({
  /** In the language that explains: what to do differently, and in which order. */
  way: z.string(),
  turns: z.array(z.object({ by: z.enum(['me', 'them']), text: z.string(), /** What the learner said at this point, and why this is better. */ said: z.string().nullable(), why: z.string().nullable() })),
});
export type TalkIdeal = z.infer<typeof TalkIdeal>;
/** What a talk is marked on, each from 0 to 10. */
export const SCORE_PARTS = ['task', 'grammar', 'words', 'flow', 'natural'] as const;
export type ScorePart = (typeof SCORE_PARTS)[number];
export const TalkScore = z.object({
  /** Out of 100. */
  total: z.number(),
  marks: z.array(z.object({ part: z.enum(SCORE_PARTS), mark: z.number(), why: z.string() })),
  /** In the language that explains: what an examiner would say, and what would raise it most. */
  verdict: z.string(),
  next: z.string(),
});
export type TalkScore = z.infer<typeof TalkScore>;
export const TalkReview = z.object({
  /** One thing that worked, in the language that explains. */
  praise: z.string(),
  fixes: z.array(TalkFix),
  /** Right, but people say it differently. */
  nicer: z.array(z.object({ said: z.string(), better: z.string(), why: z.string() })),
  /** The goals that were reached, by their place. */
  goals: z.array(z.number()),
  /** The same talk or text as a native speaker might have it. */
  model: z.string().nullable(),
  /** Written after the feedback, for a conversation. */
  ideal: TalkIdeal.optional(),
  score: TalkScore.optional(),
});
export type TalkReview = z.infer<typeof TalkReview>;
/** Doing a scene once. Doing it again makes another round. */
export interface TalkRound { id: string; number: number; turns: TalkTurn[]; reached: number[]; /** The partner has said goodbye. */ over: boolean; ideas: TalkIdea[]; /** How long a talk took. */ seconds: number; review: TalkReview | null; doneAt: number | null }
export interface TalkRow { id: string; learning: Learning; native: Native; level: Cefr; kind: TalkKind; /** The learner's own idea. */ own: boolean; scene: TalkScene; createdAt: number; rounds: TalkRound[] }
/** A mistake to say right from memory. It is gone after three times on different days. */
export interface Slip extends TalkFix { learning: Learning; native: Native; right: number }
export type TalkCard = Pick<TalkRow, 'id' | 'kind' | 'own' | 'level'> & Pick<TalkScene, 'title' | 'place' | 'partner' | 'manner' | 'goals'> & { image: string | null; /** Finished rounds. */ times: number; /** Begun and not finished. */ open: boolean; /** Out of 100, one for each time that was marked. */ scores: number[]; doneAt: number | null };
export interface TalkHome { ready: TalkCard[]; done: TalkCard[]; /** The last scores, the newest at the end. */ scores: number[]; making: TalkKind[]; /** Mistakes that wait to be said right. */ slips: number; habits: { kind: SlipKind; times: number; from: string; to: string }[]; stopped: { reason: Reason; provider: ProviderId } | null }

/** The study of one day so far and the minutes planned for it, beside all the study towards the hours goal of the language being learned. */
export interface StudyToday { day: number; seconds: number; plan: number; total: number; goalHours: number }
