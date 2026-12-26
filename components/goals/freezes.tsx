import { count } from '@/lib/client/format';
import { FREEZE_EVERY, freezesHeld, type Streak } from '@/lib/core/streak';

type Held = Pick<Streak, 'count' | 'freezes' | 'nextFreeze'>;

/** The freezes held, as blocks of ice, and how to get one. */
export function Freezes({ streak: { count: days, freezes, nextFreeze }, short }: { streak: Held; short?: boolean }) {
  return (
    <div className="freezes">
      <span role="img" aria-label={`${freezes} of ${freezesHeld(days)} freezes`}>{Array.from({ length: freezesHeld(days) }, (_, i) => <Ice key={i} full={i < freezes} />)}</span>
      <p className="sm muted">
        {short
          ? `${freezes ? count(freezes, 'freeze') : 'No freeze'} saved.${nextFreeze !== null ? ` ${count(nextFreeze, 'more day')} for the next.` : ''}`
          : `A freeze covers a day you miss, by itself. You earn one every ${FREEZE_EVERY} days and can hold ${freezesHeld(days)}.`}
      </p>
    </div>
  );
}

export const Ice = ({ full }: { full: boolean }) => (
  <svg className={full ? 'ice-cube' : 'ice-cube hollow'} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500 20.500 7v10L12 21.500 3.500 17V7z" /><path d="M3.500 7 12 11.500 20.500 7M12 11.500v10" /></svg>
);
