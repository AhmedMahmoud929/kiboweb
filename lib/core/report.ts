// Everything about one scene as Markdown: to keep, or to give to another AI.
import type { ScorePart, TalkKind, TalkRound, TalkRow } from '../contract';
import { LEARNING_INFO, NATIVE_INFO } from '../languages';
import { frameText } from './frame';
import { mannerOf } from './manners';
import { perMinute, usedIn } from './talk';
import { slug } from './term';

const WHAT: Record<TalkKind, string> = { chat: 'Conversation', tell: 'Talk alone', write: 'Writing' };
const PART: Record<ScorePart, string> = { task: 'Getting it done', grammar: 'Grammar', words: 'Vocabulary', flow: 'Fluency and linking', natural: 'Sounding natural' };
/** The local day and time, the same in every language. */
const dayOf = (at: number) => { const d = new Date(at); const two = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
/** A text of several lines stays inside its quote. */
const quote = (text: string) => text.split('\n').map((l) => `> ${l}`).join('\n');
const section = (title: string, lines: string[]) => (lines.length ? [`### ${title}`, '', ...lines, ''] : []);

function roundOf(talk: TalkRow, round: TalkRound): string[] {
  const { kind, scene, learning } = talk;
  const { review, turns } = round;
  const name = scene.partner?.name ?? 'Partner';
  const mine = turns.filter((t) => t.by === 'me').map((t) => t.text).join('\n');
  const said = kind === 'chat'
    ? turns.flatMap((t) => [`**${t.by === 'me' ? `Learner${t.aloud === false ? ' (typed)' : ''}` : name}:** ${t.text}`, ''])
    : [quote(mine), ''];
  const used = scene.words.filter((w) => usedIn(mine, w.term, learning)).map((w) => frameText(w.term));
  const missed = scene.words.map((w) => frameText(w.term)).filter((w) => !used.includes(w));
  const ideal = review?.ideal;
  return [
    `## Time ${round.number}${round.doneAt === null ? ', not finished' : `, ${dayOf(round.doneAt)}`}`, '',
    ...section('Goals', scene.goals.map((g, i) => `- [${round.reached.includes(i) ? 'x' : ' '}] ${g}`)),
    `### ${kind === 'chat' ? 'What was said' : kind === 'tell' ? 'What the learner said' : 'What the learner wrote'}`, '', ...said,
    ...(kind === 'tell' && perMinute(mine, round.seconds) ? [`Speed: ${perMinute(mine, round.seconds)} words a minute, ${round.seconds} seconds.`, ''] : []),
    ...(!review ? ['No feedback was asked for this time.', ''] : [
      ...(review.score ? section(`Score: ${review.score.total} out of 100`, ['The scale is the same for every level: 50 is about B1, 65 about B2, 85 about C1.', '', ...review.score.marks.map((m) => `- ${PART[m.part]}: ${m.mark}/10. ${m.why}`), '', review.score.verdict, '', `What would raise it most: ${review.score.next}`]) : []),
      ...section('What went well', [review.praise]),
      ...section('Mistakes', review.fixes.flatMap((f, i) => [`${i + 1}. **${f.kind}**`, `   - Said: ${f.said}`, `   - Right: ${f.better}`, `   - Why: ${f.why}`])),
      ...section('Right, but people say it differently', review.nicer.flatMap((n) => [`- ${n.said} → **${n.better}**${n.why ? ` (${n.why})` : ''}`])),
      ...section(kind === 'write' ? 'How a native speaker might write it' : 'How a native speaker might say it', review.model ? [quote(review.model)] : []),
      ...(ideal ? ['### How the conversation should have gone', '', ideal.way, '', ...ideal.turns.flatMap((t) => [`**${t.by === 'me' ? 'Learner' : name}:** ${t.text}`, ...(t.said ? [`- The learner said: ${t.said}`] : []), ...(t.why ? [`- Why this is better: ${t.why}`] : []), ''])] : []),
    ]),
    ...section('Words to use', [...(used.length ? [`- Used: ${used.join(', ')}`] : []), ...(missed.length ? [`- Not used: ${missed.join(', ')}`] : [])]),
  ];
}

export function reportOf(talk: TalkRow): string {
  const { kind, scene, learning, native, level } = talk;
  const rounds = talk.rounds.filter((r) => r.doneAt !== null);
  const spoken = rounds.some((r) => r.turns.some((t) => t.by === 'me' && t.aloud !== false));
  return [
    `# ${scene.title}`, '',
    `${kind === 'write' ? 'A text a learner wrote' : kind === 'tell' ? 'A short talk a learner gave' : 'A practice conversation between a learner and an AI playing the other person'}, with the feedback they got. ${kind === 'write' ? 'The learner’s words are' : 'The learner’s lines are'} exactly as they were given, mistakes included.${spoken ? ' Some were spoken, so a word that makes no sense may have been heard wrong by speech recognition.' : ''}`, '',
    `- Kind: ${WHAT[kind]}`,
    `- Learning: ${LEARNING_INFO[learning].name}, level ${level}`,
    `- Explanations in: ${NATIVE_INFO[native].name}`,
    ...(scene.partner ? [`- ${kind === 'write' ? 'Written to' : 'Partner'}: ${scene.partner.name}, ${scene.partner.who}${kind === 'chat' ? ` (${mannerOf(scene).label.toLowerCase()})` : ''}`] : []),
    ...(scene.place ? [`- Situation: ${scene.place}`] : []),
    ...(kind !== 'chat' && scene.opener ? [`- ${kind === 'tell' ? 'Question' : 'The message they answer'}: ${scene.opener.replace(/\s+/g, ' ')}`] : []),
    '', ...rounds.flatMap((r) => roundOf(talk, r)),
  ].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
export const reportName = ({ scene, rounds }: TalkRow): string => `kiboweb-${slug(scene.title) || 'talk'}-${dayOf(rounds.findLast((r) => r.doneAt !== null)?.doneAt ?? 0).slice(0, 10)}.md`;
