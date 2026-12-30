import Link from 'next/link';
import type { EpisodeCard, Shadowed } from '@/lib/contract';
import { count } from '@/lib/client/format';
import { Icon, type IconName } from '../icon';

type Part = 'finished' | 'questions' | 'words' | 'structures' | 'shadowing';
interface Step { part: Part; icon: IconName; /** Half: it was begun. */ is: 'yes' | 'half' | 'no'; says: string }
const SHADOWED: Record<Shadowed, Pick<Step, 'is' | 'says'>> = { done: { is: 'yes', says: 'Shadowed' }, some: { is: 'half', says: 'Partly shadowed' }, no: { is: 'no', says: 'Not shadowed' } };

/** The same five things for every episode, always in this order. */
const stepsOf = ({ state, score, took }: EpisodeCard): Step[] => [
  { part: 'finished', icon: 'check', ...(state === 'watched' ? { is: 'yes', says: 'Finished' } : { is: state === 'started' ? 'half' : 'no', says: 'Not finished' }) },
  { part: 'questions', icon: 'riddle', is: score ? 'yes' : 'no', says: score ? `${score.right} of ${score.of} right` : 'Answer questions' },
  { part: 'words', icon: 'list', is: took?.words.length ? 'yes' : 'no', says: took?.words.length ? count(took.words.length, 'word') : 'No words' },
  { part: 'structures', icon: 'blocks', is: took?.structures ? 'yes' : 'no', says: took?.structures ? count(took.structures, 'structure') : 'No structures' },
  { part: 'shadowing', icon: 'mic', ...SHADOWED[took?.shadowed ?? 'no'] },
];

/** Opens an episode at its questions. */
export const questionsOf = (id: string) => `/episode/${id}?ask`;

/** What was done with an episode and what was not, from watching it to saying it. With `links`, each leads to its part of the page. Questions that were not answered can be answered from here. */
export function Trail({ episode, links }: { episode: EpisodeCard; links?: boolean }) {
  return (
    <ol className={links ? 'trail large' : 'trail'}>
      {stepsOf(episode).map(({ part, icon, is, says }) => {
        const inside = <><span className="dot"><Icon name={icon} /></span><span className="num">{says}</span></>;
        const answer = part === 'questions' && is === 'no';
        return <li key={part} className={is}>{answer ? <Link className="to-answer" href={questionsOf(episode.id)} prefetch={false}>{inside}</Link> : links ? <a href={`#${part}`}>{inside}</a> : inside}</li>;
      })}
    </ol>
  );
}
