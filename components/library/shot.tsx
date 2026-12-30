import type { EpisodeCard } from '@/lib/contract';
import { isSquare, symbolOf } from '@/lib/core/pictures';
import { Bar } from '../common';
import { Icon } from '../icon';
import { clockTime } from './words';

/** A square cover is shown whole. Many episodes share it, so what tells them apart stands beside it. */
export const Shot = ({ episode: { image, seconds, at, state, source, name, topic } }: { episode: EpisodeCard }) => (
  <span className={isSquare(image) ? 'shot square' : 'shot'}>
    {isSquare(image) && <><span className="back" style={{ backgroundImage: `url(${JSON.stringify(image)})` }} /><span className="sign" aria-hidden="true">{symbolOf({ source, name, topic })}</span></>}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={image} alt="" decoding="async" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
    {state === 'watched' ? <span className="len"><Icon name="check" />Finished</span> : <span className="len num">{clockTime(seconds)}</span>}
    {state === 'started' && <Bar label={`${clockTime(at)} of ${clockTime(seconds)}`} value={at} max={seconds} />}
  </span>
);
