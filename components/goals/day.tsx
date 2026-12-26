'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { count, dayName, longDayName } from '@/lib/client/format';
import { BIG_DAY, DAY_NEEDS, flameOf } from '@/lib/core/streak';
import type { Goals } from '@/lib/game-store';
import type { Progress } from '@/lib/store';
import { Bar } from '../common';
import { Icon } from '../icon';
import { ChooseGoals } from './choose';
import { Cheers } from './cheers';
import { Flame } from './flame';
import { Freezes, Ice } from './freezes';
import { isDone, leftToday, TASK } from './words';

type StreakNow = Progress['streak'];

/** Today: the streak with its flame, and the goals of the day. */
export function Day({ streak, week, goals, onCheered }: { streak: StreakNow; week: Progress['days']; goals: Goals; onCheered: () => void }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const { today, tasks, news, mine } = goals;
  const frozen = streak.frozen > 0;
  const left = tasks.filter((t) => !isDone(t)).length;
  return (
    <div className="day">
      <Cheers goals={goals} onClose={onCheered} />
      <section className="fire" data-size={flameOf(streak.count)} data-is={frozen ? 'frozen' : streak.count ? undefined : 'out'} aria-labelledby="streak">
        <div className={news.day ? 'burning caught' : 'burning'}>
          <Flame count={streak.count} lit={today.done} frozen={frozen} />
          <h2 id="streak">{streak.count ? <><b className="num">{streak.count}</b>{frozen ? ' days, frozen' : ' day streak'}</> : 'Light your streak'}</h2>
        </div>
        <p>{lineOf(streak, today)}</p>
        <ol className="week">
          {week.map((d) => (
            <li key={d.day} className={d.day === week.find((w) => w.state === 'today')?.day || (today.done && d.day === week.findLast((w) => w.state !== 'none')?.day) ? 'now' : undefined} data-is={d.state}>
              <i aria-hidden="true">{d.state === 'studied' ? <Icon name="check" /> : d.state === 'frozen' ? <Ice full /> : null}</i>
              <span>{dayName(d.day)}</span>
              <span className="sr">{d.state === 'none' ? '' : d.state}</span>
            </li>
          ))}
        </ol>
        {(streak.count > 0 || streak.freezes > 0) && <Freezes streak={streak} short />}
      </section>
      <section className="tasks" aria-labelledby="tasks">
        <div className="head"><h2 id="tasks">{left ? 'Today’s goals' : 'All goals done'}</h2><span className="sm muted num">{tasks.length - left} of {tasks.length}</span>
          <Button type="button" variant="ghost" onClick={() => setChoosing(true)}><Icon name="edit" />{mine ? 'Change' : 'Choose mine'}</Button></div>
        <GoalList goals={goals} />
        <p className="sm muted">{left ? 'Your streak doesn’t need these.' : mine ? 'They start again tomorrow.' : 'Three new ones come tomorrow.'}</p>
        {choosing && <ChooseGoals goals={goals} onClose={() => setChoosing(false)} onSaved={() => router.refresh()} />}
      </section>
    </div>
  );
}

/** The goals of today, each opening the place where it is reached. */
export function GoalList({ goals: { tasks, due } }: { goals: Goals }) {
  return (
    <ul>
      {tasks.map((t) => {
        const { icon, text, unit } = TASK[t.kind];
        const done = isDone(t);
        const said = text(t.target || t.asked);
        const href = TASK[t.kind].href ?? (due ? '/review' : '/library');
        const inside = (
          <>
            <span className="sign"><Icon name={done && t.target ? 'check' : icon} /></span>
            <span className="what">{said}{!done && t.target > 1 && <Bar label={said} value={t.now} max={t.target} />}</span>
            <span className="sm muted num">{!t.target ? 'None due' : done ? 'Done' : `${t.now} of ${t.target}${unit ? ` ${unit}` : ''}`}</span>
          </>
        );
        return <li key={t.kind} className={done ? 'done' : undefined}>{done || (href === '/review' && !due) ? <div>{inside}</div> : <Link href={href}>{inside}</Link>}</li>;
      })}
    </ul>
  );
}

function lineOf({ count: days, frozen, freezes, lost, longest }: StreakNow, today: Goals['today']): string {
  if (lost) {
    const back = `${BIG_DAY.reviews} reviews or ${BIG_DAY.minutes} minutes in one day, by ${longDayName(lost.until)}, bring it back.`;
    return `Your ${lost.count}-day streak ended. ${back}`;
  }
  if (frozen) return `You missed ${frozen === 1 ? 'yesterday' : `${frozen} days`}, so ${frozen === 1 ? 'a freeze' : `${frozen} freezes`} kept your streak. ${leftToday(today)} light it again.${freezes ? '' : ' That was your last freeze.'}`;
  if (today.done) return 'Today counts. See you tomorrow.';
  if (days) return `${leftToday(today)} keep it going today.`;
  return `${DAY_NEEDS.reviews} reviews or ${today.needs} minutes start it.${longest > 1 ? ` Your longest was ${count(longest, 'day')}.` : ''}`;
}
