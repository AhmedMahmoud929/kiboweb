'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { CardImage, NextStep } from '@/lib/contract';
import { plain } from '@/lib/core/answers';
import type { Cards } from '@/lib/core/limits';
import { frameText } from '@/lib/core/frame';
import type { Goals } from '@/lib/game-store';
import type { Learning, Native } from '@/lib/languages';
import { Cheers } from '../goals/cheers';
import { GoalList } from '../goals/day';
import { Flame } from '../goals/flame';
import { isDone, leftToday } from '../goals/words';
import { Icon } from '../icon';
import { Scene } from '../scene';
import { Sentence } from '../sentence';
import { Hear, Key, Own } from '../common';
import { heldText, MoreToday } from '../more-today';
import { GO_ON, NextUp } from '../next-up';
import { useKeys } from '@/lib/client/use-keys';

export interface Done {
  id: string; term: string; learning: Learning; correct: boolean; fix: { from: string; to: string } | null;
  forgot: { native: Native; meaning: string; sentence: string } | null;
}
interface Today { streak: number; goals: Goals; tomorrow: number; held: Cards; next: NextStep | null }

export function Finish({ done, total, minutes, photo, onContinue }: { done: Done[]; total: number; minutes: number; photo: { image: CardImage; alt: string } | null; onContinue: () => void }) {
  const router = useRouter();
  const [today, setToday] = useState<Today | null>(null);
  useEffect(() => void api<Today>('GET', 'today').then(setToday, () => {}), []);
  const left = total - done.length;
  const forgot = done.filter((d) => d.forgot);
  const fixes = done.filter((d) => d.fix && !d.forgot);
  const right = done.filter((d) => d.correct).length;
  const next = left ? null : today?.next ?? null;
  const waiting = today ? heldText(today.held) : '';
  const leave = () => router.push('/');
  useKeys({ Escape: leave, Enter: left ? onContinue : next ? () => router.push(next.href) : leave });

  const title = left ? `${count(done.length, 'review')} done, ${left} left` : `${count(done.length, 'review')} done${right === done.length ? ', no fixes' : ''}`;
  const heading = <h1 className="cap" style={{ lineHeight: 1.4, fontWeight: 500, ...(photo ? {} : { marginTop: 'var(--s7)' }) }}>{title}</h1>;
  return (
    <main className="fin nofoot">
      {today && <Cheers goals={today.goals} />}
      {photo ? <Scene image={photo.image} alt={photo.alt}>{heading}</Scene> : heading}
      <dl className="stats">
        <div><dt>time</dt><dd className="num">{minutes} min</dd></div>
        <div><dt>without a fix</dt><dd className="num">{right}</dd></div>
        <div className={today?.goals.news.day ? 'caught' : undefined}><dt>streak</dt><dd className="num">{today ? <><Flame count={today.streak} lit={today.goals.today.done} />{count(today.streak, 'day')}</> : '…'}</dd></div>
      </dl>
      {left > 0 && (
        <p className="muted mt-8 max-w-[44ch]">
          Your answers are saved.{today && (today.goals.today.done ? ' Today already counts for your streak.' : ` ${leftToday(today.goals.today)} for today to count.`)}
        </p>
      )}
      {forgot.length > 0 && (
        <section className="again">
          <h2>Words to look at again</h2>
          <ul className="rows">
            {forgot.map(({ id, term, learning, forgot: f }) => f && (
              <li key={id}>
                <div><Link href={`/words/${id}`} lang={learning}>{frameText(term)}</Link><Own native={f.native} className="muted">{f.meaning}</Own></div>
                <p><Sentence bare text={f.sentence} learning={learning} /></p>
                <Hear text={plain(f.sentence)} learning={learning} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {!left && fixes.length > 0 && (
        <section className="again">
          <h2>Say these once more</h2>
          <ul className="rows">
            {fixes.map(({ id, term, learning, fix }) => fix && (
              <li key={id}><Link href={`/words/${id}`} lang={learning}>{frameText(term)}</Link><p lang={learning} dir="ltr"><span>{fix.from}</span><b><Icon name="right" /><span className="sr">becomes</span>{fix.to}</b></p><Hear text={fix.to} learning={learning} /></li>
            ))}
          </ul>
        </section>
      )}
      {!left && !forgot.length && !fixes.length && today && <p className="muted mt-8">Tomorrow: {count(today.tomorrow, 'review')}.</p>}
      {!left && waiting && <p className="muted mt-4">That is your limit for today. {waiting}</p>}
      {!left && today && <GoalsNow goals={today.goals} />}
      {next && <NextUp step={next} />}
      <div className="acts">
        {left > 0 && <Button type="button" variant="secondary" size="lg" onClick={leave}>Done for now<Key>Esc</Key></Button>}
        {!left && waiting && today && <MoreToday ghost held={today.held} />}
        {next && <Button type="button" variant="secondary" size="lg" onClick={leave}>Done<Key>Esc</Key></Button>}
        {next ? <Link className={buttonVariants({ size: 'lg' })} href={next.href}>{GO_ON[next.kind]}<Key>Enter</Key></Link>
          : <Button type="button" size="lg" autoFocus onClick={left ? onContinue : leave}>{left ? 'Continue' : 'Done'}<Key>Enter</Key></Button>}
      </div>
    </main>
  );
}

/** Where the day stands after a session, so it is clear what is left. */
function GoalsNow({ goals }: { goals: Goals }) {
  const done = goals.tasks.filter(isDone).length;
  if (done === goals.tasks.length) return <p className="day-done"><Icon name="check" />All of today’s goals are done</p>;
  return <section className="again tasks"><div className="head"><h2>Today’s goals</h2><span className="sm muted num">{done} of {goals.tasks.length}</span></div><GoalList goals={goals} /></section>;
}
