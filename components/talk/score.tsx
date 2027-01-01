'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ScorePart, TalkKind, TalkRow, TalkScore } from '@/lib/contract';
import { levelOfScore } from '@/lib/core/talk-sizes';
import { cn } from '@/lib/utils';
import { Mixed, Own } from '../common';
import { Icon } from '../icon';

const toneOf = (total: number) => (total < 43 ? 'low' : total < 70 ? 'mid' : 'high');
const AROUND = 2 * Math.PI * 44;

/** A score in a ring that fills up to it. */
export const Ring = ({ total, big = false }: { total: number; big?: boolean }) => (
  <span className={cn('gauge', `at-${toneOf(total)}`, big && 'big')} role="img" aria-label={`Score ${total} out of 100`}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="44" className="to" strokeDasharray={`${(total / 100) * AROUND} ${AROUND}`} /></svg>
    <b className="num" aria-hidden="true">{total}</b>
  </span>
);

const NAMES: Record<ScorePart, string> = { task: 'Getting it done', grammar: 'Grammar', words: 'Vocabulary', flow: 'Fluency', natural: 'Sounding natural' };
const nameOf = (part: ScorePart, kind: TalkKind) => (part === 'flow' && kind === 'write' ? 'How it reads' : NAMES[part]);

/** What an examiner would give, and why. */
export function Score({ talk, score, before, failed, onAgain }: { talk: TalkRow; score: TalkScore | undefined; /** The score of the time before. */ before: number | null; failed: boolean; onAgain: () => void }) {
  const [why, setWhy] = useState(false);
  if (!score)
    return (
      <section className="score wait" aria-label="Score">
        {failed ? <><p className="muted" role="status">The score didn’t arrive.</p><Button type="button" variant="secondary" onClick={onAgain}><Icon name="retry" />Try again</Button></>
          : <><span className="spin" /><p className="muted" role="status">Marking it. A few seconds.</p></>}
      </section>
    );
  const change = before === null ? 0 : score.total - before;
  return (
    <section className="score" aria-label="Score">
      <div className="sum">
        <Ring total={score.total} big />
        <p className="sm muted num">out of 100</p>
        <p className="sm">Sounds like {levelOfScore(score.total)}</p>
        {before !== null && <p className={cn('sm num', change > 0 && 'up')}>{change > 0 ? `${change} more than last time` : change < 0 ? `${-change} less than last time` : 'The same as last time'}</p>}
      </div>
      <div className="told">
        <Own native={talk.native}><Mixed text={score.verdict} card={talk} /></Own>
        <dl className="marks">
          {score.marks.map(({ part, mark, why: reason }) => (
            <div key={part}>
              <dt>{nameOf(part, talk.kind)}</dt>
              <dd className={`at-${toneOf(mark * 10)}`}><span className="bar" aria-hidden="true"><i style={{ width: `${mark * 10}%` }} /></span><b className="num">{mark}<span className="sr"> out of 10</span></b></dd>
              {why && <dd className="why"><Own native={talk.native} className="sm muted"><Mixed text={reason} card={talk} /></Own></dd>}
            </div>
          ))}
        </dl>
        <Button type="button" variant="ghost" aria-expanded={why} onClick={() => setWhy(!why)}>{why ? 'Hide the reasons' : 'Why these marks'}<Icon name="down" /></Button>
        <div className="raise"><p className="sm muted">What would raise it most</p><Own native={talk.native}><Mixed text={score.next} card={talk} /></Own></div>
      </div>
    </section>
  );
}
