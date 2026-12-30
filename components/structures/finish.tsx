'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { OWNED, type Lesson } from '@/lib/contract';
import { plain } from '@/lib/core/answers';
import type { Goals } from '@/lib/game-store';
import { Hear, Key } from '../common';
import { Cheers } from '../goals/cheers';
import { Flame } from '../goals/flame';
import { useShell } from '../shell';
import { Lit, Place } from './place';

/** The text it came from, and how many of its structures were owned without this one. */
export interface FromText { title: string; owned: number; total: number }

/** The end of one structure: the learner's own line, which is what they came for. `said` is null when none was right. */
export function Finish({ from, id, lesson, pictures, said, right, joined, next, back }: { from: FromText; id: string; lesson: Lesson; pictures: string[]; said: string | null; right: number; joined: boolean; next: string | null; back: string }) {
  const router = useRouter();
  const { toast } = useShell();
  const [today, setToday] = useState<{ streak: number; goals: Goals } | null>(null);
  const [kept, setKept] = useState(joined);
  useEffect(() => void api<{ streak: number; goals: Goals }>('GET', 'today').then(setToday, () => {}), []);
  const leave = () => router.push(back);
  const more = () => router.push(next ?? back);
  useKeys({ Escape: leave, Enter: more });
  const undo = () => void api('POST', 'structures', { do: 'leave', id }).then(() => setKept(false), (e: unknown) => toast(messageOf(e)));

  const mine = from.owned + Number(right >= OWNED);
  const line = said ?? lesson.card.situations[0]?.answer ?? lesson.line;
  const title = !said ? 'Take this line with you' : right >= OWNED ? 'You can say this now' : 'You said it right';
  return (
    <main className="fin nofoot" data-not-study="">
      {today && <Cheers goals={today.goals} />}
      <Place pictures={pictures}>
        <div className="cap quote" lang={lesson.card.learning} dir="ltr"><span><Lit text={line} /></span><Hear text={plain(line)} learning={lesson.card.learning} /></div>
      </Place>
      <h1 className="mt-6">{title}</h1>
      <p className="muted mt-2" role="status">
        {kept ? <>It will come back in your reviews. <button type="button" className="link" onClick={undo}>Undo</button></>
          : joined ? 'It stays out of your reviews.'
          : right >= OWNED ? 'It is one of your own lines.' : right > 0 ? 'One more line, and it is yours.' : 'Come back to it when you like. It is still here.'}
      </p>
      {today?.goals.news.day && <p className="day-done"><Flame count={today.streak} lit />{count(today.streak, 'day')} in a row</p>}
      {from.total > 1 && (
        <div className="from-text">
          <span className="segs" aria-hidden="true">{Array.from({ length: from.total }, (_, i) => <i key={i}><b style={{ width: i < mine ? '100%' : 0 }} /></i>)}</span>
          <p className="sm muted num">{mine} of {from.total} from “<span lang={lesson.card.learning}>{from.title}</span>”</p>
        </div>
      )}
      <div className="acts">
        {next && <Button type="button" variant="ghost" size="lg" onClick={leave}>Done<Key>Esc</Key></Button>}
        <Button type="button" size="lg" autoFocus onClick={more}>{next ? 'Next structure' : 'Done'}<Key>Enter</Key></Button>
      </div>
    </main>
  );
}
