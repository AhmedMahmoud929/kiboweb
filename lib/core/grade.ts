// A score out of 100 that means the same every time. The AI marks five things; the sum and its limits are made here, so that a friendly mood cannot lift it.
import { z } from 'zod';
import { SCORE_PARTS, type Cefr, type ScorePart, type TalkKind, type TalkScene, type TalkScore, type TalkTurn } from '../contract';
import { isIn, type Tongues } from '../languages';
import { ask, parseWith, type Parsed } from './ask';
import type { Ai } from './deps';
import { AppError } from './errors';
import { tag } from './prompts';
import { perMinute, wordCount } from './talk';
import { gradeSystem } from './talk-prompts';
import { wrongLanguage } from './validate';

const Mark = z.object({ why: z.string().min(1).max(300), mark: z.number().min(0).max(10) });
export const Graded = z.object({ mistakes: z.number().int().min(0).max(200), task: Mark, grammar: Mark, words: Mark, flow: Mark, natural: Mark, verdict: z.string().min(1).max(600), next: z.string().min(1).max(300) });
export type Graded = z.infer<typeof Graded>;

const WEIGHT: Record<ScorePart, number> = { task: 2.5, grammar: 2.5, words: 2, flow: 1.5, natural: 1.5 };
/** With more mistakes than this in 100 words, grammar gets no more than that. */
const MISTAKES: [over: number, most: number][] = [[20, 2], [14, 3], [10, 4], [7, 5], [4, 6], [2, 7.5], [0.9, 9]];
/** With fewer words than this nobody can show more than that. */
const SHORT: [under: number, most: number][] = [[12, 20], [25, 40], [45, 60]];
/** What reaching none, some or most of the goals is worth at best. */
const reachedMost = (share: number) => (share >= 1 ? 10 : share >= 0.6 ? 6.5 : share > 0 ? 4.5 : 2);

/** Some answers come with a backslash before each quotation mark. */
const plain = (text: string) => text.replace(/\\+(?=["'“”])/g, '');

/** The marks with their limits, and the sum of them. */
export function scoreOf(graded: Graded, { words, reached, goals }: { words: number; /** Null when nobody counted them. */ reached: number | null; goals: number }): TalkScore {
  const per100 = (graded.mistakes / Math.max(words, 30)) * 100;
  const most: Partial<Record<ScorePart, number>> = {
    grammar: MISTAKES.find(([over]) => per100 > over)?.[1] ?? 10,
    ...(reached !== null && goals > 0 && { task: reachedMost(reached / goals) }),
  };
  const marks = SCORE_PARTS.map((part) => ({ part, mark: Math.round(Math.min(graded[part].mark, most[part] ?? 10) * 2) / 2, why: plain(graded[part].why) }));
  const sum = Math.round(marks.reduce((n, m) => n + m.mark * WEIGHT[m.part], 0));
  return { total: Math.min(sum, SHORT.find(([under]) => words < under)?.[1] ?? 100), marks, verdict: plain(graded.verdict), next: plain(graded.next) };
}

interface Marked extends Tongues { level: Cefr; kind: TalkKind; scene: TalkScene; turns: TalkTurn[]; /** Goals the partner saw reached. */ reached: number[] | null; seconds: number }

export async function gradeTalk(ai: Ai, { kind, scene, turns, reached, seconds, ...learner }: Marked, signal?: AbortSignal): Promise<TalkScore> {
  const mine = turns.filter((t) => t.by === 'me');
  const said = mine.map((t) => t.text).join('\n');
  const words = wordCount(said);
  const speed = kind === 'tell' ? perMinute(said, seconds) : 0;
  const content = [
    tag('situation', scene.place), ...(scene.goals.length ? [tag('goals', scene.goals.join('\n'))] : []),
    ...(kind === 'chat' ? turns.map((t) => tag(t.by === 'me' ? 'learner' : 'partner', t.text)) : [...(scene.opener ? [tag(kind === 'write' ? 'message' : 'question', scene.opener)] : []), tag('learner', said)]),
    ...(mine.some((t) => t.raw) ? [tag('as_it_was_heard', mine.map((t) => t.raw ?? t.text).join('\n'))] : []),
    tag('facts', [`${words} words${kind === 'chat' ? ` in ${mine.length} lines` : ''}`, ...(speed ? [`${speed} words a minute`] : []), ...(reached && scene.goals.length ? [`${reached.length} of ${scene.goals.length} goals reached`] : [])].join(', ')),
    'Mark it.',
  ].join('\n');
  const { result } = await ask(ai, { job: 'check', system: gradeSystem(learner.level, learner, kind), content: [{ type: 'text', text: content }], toolName: 'grade_talk', schema: Graded, maxTokens: 1800, urgent: true, signal }, (data): Parsed<Graded> => {
    const parsed = parseWith(Graded, data);
    if (!parsed.ok) return parsed;
    const { verdict, next } = parsed.value;
    const problems = [...(isIn(learner.native, verdict) ? [] : [wrongLanguage('verdict', learner)]), ...(isIn(learner.native, next) ? [] : [wrongLanguage('next', learner)])];
    return problems.length ? { ok: false, problems } : parsed;
  });
  if (!result.ok) throw new AppError('unavailable', 'the AI reply for the score was not usable', 'bad_reply');
  return scoreOf(result.value, { words, reached: reached?.length ?? null, goals: scene.goals.length });
}
