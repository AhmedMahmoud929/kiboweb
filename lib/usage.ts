import type { UsageRow } from './contract';

/** What each kind of call was for, by the name of the tool the AI answers with. */
const PURPOSES: Record<string, string> = {
  plan_card: 'Writing cards', write_card: 'Writing cards',
  photo_searches: 'Choosing photos', pick_photo: 'Choosing photos', draw_scenes: 'Choosing photos', moment_photos: 'Choosing photos',
  translate: 'Translating sentences', translate_lines: 'Translating sentences',
  describe_words: 'Word facts',
  check_sentence: 'Checking sentences', look_up: 'Explaining tapped words', answer_question: 'Questions about cards',
  find_structures: 'Structures', teach_structure: 'Structures', judge_structures: 'Structures',
  write_story: 'Stories', draw_cover: 'Stories', write_quiz: 'Library questions', find_answer: 'Library questions',
  write_scenes: 'Scenes to talk in', ideal_talk: 'Ideal conversations', answer_line: 'Speaking and writing', review_talk: 'Speaking and writing', grade_talk: 'Scores of talks', how_to_say: 'Speaking and writing',
  new_situations: 'New situations', reply: 'Tests in Settings',
};
/** The three jobs of Settings, and what belongs to each. */
const JOB_OF: Record<string, string> = { 'Choosing photos': 'Choose photo', 'Tests in Settings': 'Choose photo', 'Checking sentences': 'Check answers', 'Speaking and writing': 'Check answers', 'Explaining tapped words': 'Check answers', 'Questions about cards': 'Check answers', 'Translating sentences': 'Check answers' };
export const jobOf = (row: UsageRow) => JOB_OF[purposeOf(row)] ?? 'Write cards';
export const purposeOf = (row: UsageRow) => PURPOSES[row.tool] ?? 'Other';

export interface Sum { calls: number; silent: number; input: number; output: number; cost: number | null }
export const sumOf = (rows: UsageRow[]): Sum => rows.reduce<Sum>((s, r) => ({
  calls: s.calls + r.calls, silent: s.silent + r.silent, input: s.input + r.input, output: s.output + r.output, cost: r.cost === null ? s.cost : (s.cost ?? 0) + r.cost,
}), { calls: 0, silent: 0, input: 0, output: 0, cost: null });
export const tokensOf = (s: Pick<Sum, 'input' | 'output'>) => s.input + s.output;

/** Rows that share a key, added up, the most used first. */
export function groupBy(rows: UsageRow[], key: (row: UsageRow) => string): { key: string; rows: UsageRow[]; sum: Sum }[] {
  const groups = new Map<string, UsageRow[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups].map(([k, r]) => ({ key: k, rows: r, sum: sumOf(r) })).sort((a, b) => tokensOf(b.sum) - tokensOf(a.sum) || b.sum.calls - a.sum.calls);
}

export interface Span { from: number; to: number; tokens: number; calls: number }
/** The bars of the chart: a day each, or a week or four weeks each when there are too many days. */
export function spansOf(rows: UsageRow[], from: number, today: number): Span[] {
  const days = today - from + 1;
  const size = days <= 31 ? 1 : days <= 7 * 31 ? 7 : 28;
  const bars = Math.ceil(days / size);
  return Array.from({ length: bars }, (_, i) => {
    const to = today - (bars - 1 - i) * size;
    const start = Math.max(from, to - size + 1);
    const sum = sumOf(rows.filter((r) => r.day >= start && r.day <= to));
    return { from: start, to, tokens: tokensOf(sum), calls: sum.calls };
  });
}

/** 950, 12.4K, 1.25M */
export function tokens(n: number): string {
  if (n < 1000) return String(n);
  const [value, unit] = n < 999_500 ? [n / 1000, 'K'] : [n / 1e6, 'M'];
  return `${value >= 100 ? Math.round(value) : Number(value.toFixed(value >= 10 ? 1 : 2))}${unit}`;
}
export const dollars = (n: number) => (n > 0 && n < 0.01 ? 'less than $0.01' : `$${n.toFixed(2)}`);
