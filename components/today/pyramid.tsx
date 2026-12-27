'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count, duration, hours, longDate } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { Activity } from '@/lib/contract';
import { pyramidOf } from '@/lib/core/pyramid';
import type { Progress } from '@/lib/store';
import { Key, Modal, Segmented } from '../common';
import { Icon } from '../icon';
import { KIND, LOGS, LONGEST } from '../progress/activities';
import { useShell } from '../shell';

/** The hours of the goal as a pyramid that is built from its base up. */
export function Pyramid({ progress: p }: { progress: Progress }) {
  const router = useRouter();
  const { toast } = useShell();
  const [logging, setLogging] = useState(false);
  const { rows, hoursEach } = useMemo(() => pyramidOf(p.goalHours), [p.goalHours]);
  const reached = p.hours >= p.goalHours;
  const open = () => setLogging(true);
  useKeys({ KeyL: open });

  const log = async (kind: Activity, minutes: number, yesterday: boolean) => {
    setLogging(false);
    try {
      const { id } = await api<{ id: number }>('POST', 'activity', { kind, minutes, yesterday });
      router.refresh();
      const undo = () => void api('DELETE', 'activity', { id }).then(() => router.refresh(), (e: unknown) => toast(messageOf(e)));
      toast(`${KIND[kind].name}, ${duration(minutes)} added${yesterday ? ' to yesterday' : ''}`, { label: 'Undo', run: undo });
    } catch (e) {
      toast(messageOf(e));
    }
  };

  return (
    <section className="pyramid" aria-labelledby="pyramid">
      <div className="said">
        <h2 id="pyramid">{p.level} → {p.goal}</h2>
        <p className="big num">{hours(Math.max(0, p.hours))} <small>of {p.goalHours} h</small></p>
      </div>
      <Squares rows={rows} filled={Math.max(0, p.hours) / hoursEach} label={`${hours(Math.max(0, p.hours))} of ${p.goalHours} hours filled`} onClick={open} />
      <div className="more">
        <p className="sm muted">
          One square is {hoursEach === 1 ? 'an hour' : count(hoursEach, 'hour')}. Study time in the app fills it by itself.
          {' '}{reached ? `You put in all ${p.goalHours} hours.` : p.finishDay !== null && p.pace ? `At ${duration(p.pace)} a week, you finish around ${longDate(p.finishDay)}.` : p.pace === null ? 'A finish date appears after one week of study.' : 'Study this week to see a finish date.'}
        </p>
        <div className="acts">
          <Button type="button" variant="secondary" onClick={open}><Icon name="plus" />Log other study<Key>L</Key></Button>
          {reached ? <Link className={buttonVariants({ variant: 'secondary' })} href="/settings#goal">Set a new goal</Link> : <Link className={buttonVariants({ variant: 'ghost' })} href="/progress">See progress</Link>}
        </div>
      </div>
      {logging && <LogStudy onClose={() => setLogging(false)} onSave={log} />}
    </section>
  );
}

const SIZE = 10;
const PITCH = 12;

function Squares({ rows, filled, label, onClick }: { rows: number[]; filled: number; label: string; onClick: () => void }) {
  const id = useId();
  // Squares filled since the page was opened come in one after the other.
  const before = useRef(filled);
  const from = Math.floor(before.current);
  useEffect(() => void (before.current = filled), [filled]);
  const base = rows[0] ?? 1;
  const whole = Math.floor(filled);
  const part = filled - whole;
  let next = 0;
  return (
    <svg role="img" aria-label={label} viewBox={`-1 -1 ${base * PITCH} ${rows.length * PITCH}`} style={{ maxWidth: base * 24 }} onClick={onClick}>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset={part} stopColor="var(--green)" /><stop offset={part} stopColor="var(--empty)" />
        </linearGradient>
      </defs>
      {rows.flatMap((n, row) => Array.from({ length: n }, (_, i) => {
        const at = next++;
        const isNew = at >= from && at < filled && filled > before.current;
        return (
          <rect key={at} x={((base - n) / 2 + i) * PITCH} y={(rows.length - 1 - row) * PITCH} width={SIZE} height={SIZE} rx={2}
            fill={at < whole ? 'var(--green)' : at === whole && part > 0 ? `url(#${id})` : 'var(--empty)'}
            className={isNew ? 'new' : undefined} style={isNew ? { animationDelay: `${(at - from) * 70}ms` } : undefined} />
        );
      }))}
    </svg>
  );
}

const TIMES = [15, 30, 60, 120];

function LogStudy({ onClose, onSave }: { onClose: () => void; onSave: (kind: Activity, minutes: number, yesterday: boolean) => void }) {
  const [kind, setKind] = useState<Activity>('watching');
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const [chosen, setChosen] = useState<number | null>(null);
  // The usual time of what was done, until another is chosen.
  const minutes = chosen ?? LOGS.find((l) => l.kind === kind)?.minutes ?? 30;
  const step = (by: number) => setChosen(Math.min(LONGEST, Math.max(5, minutes + by)));
  return (
    <Modal title="Log other study" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onSave(kind, minutes, day === 'yesterday'); }}>
        <h3 className="label mt-5">What did you do?</h3>
        <Segmented label="What did you do?" className="kinds" value={kind} onChange={setKind} options={LOGS.map((l) => ({ value: l.kind, label: <><Icon name={KIND[l.kind].icon} />{l.name}</> }))} />
        <h3 className="label mt-5">For how long?</h3>
        <Segmented label="For how long?" className="times" value={minutes} onChange={setChosen} options={TIMES.map((t) => ({ value: t, label: duration(t) }))} />
        <div className="step mt-4 justify-center">
          <Button type="button" variant="secondary" disabled={minutes <= 5} onClick={() => step(-5)}>Less 5</Button>
          <output className="num" aria-live="polite">{duration(minutes)}</output>
          <Button type="button" variant="secondary" disabled={minutes >= LONGEST} onClick={() => step(5)}>More 5</Button>
        </div>
        <h3 className="label mt-5">When?</h3>
        <Segmented label="When?" className="when" value={day} onChange={setDay} options={[{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }]} />
        {day === 'yesterday' && <p className="sm muted mt-2">It adds to your hours. A streak day is only earned on the day itself.</p>}
        <div className="acts"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button data-first="">Add {duration(minutes)}</Button></div>
      </form>
    </Modal>
  );
}
