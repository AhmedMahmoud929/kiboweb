'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { dateOf, dayName, duration, hours, longDate, shortDate } from '@/lib/client/format';
import type { WordFacts } from '@/lib/contract';
import type { DayState } from '@/lib/core/streak';
import type { Goals } from '@/lib/game-store';
import type { Progress } from '@/lib/store';
import { Badges } from '../goals/badges';
import { Cheers } from '../goals/cheers';
import { Flame } from '../goals/flame';
import { Freezes } from '../goals/freezes';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { Bar, Modal } from '../common';
import { Shelf, type ShelfBook } from '../stories/shelf';
import { Memory, type Learned } from './memory';
import { WordStats } from './word-stats';
import { KIND, LOGS, LONGEST } from './activities';

const HOURS_NOTE = <span className="muted">Hours show effort. They don’t prove a level.</span>;
/** Of the latest study, before the rest is asked for. */
const FEW = 5;

export function ProgressPage({ progress: p, goals, books, facts, learned, owned }: { learned: Learned; owned: number; facts: WordFacts[]; progress: Progress; goals: Goals; books: ShelfBook[] }) {
  const router = useRouter();
  const { toast } = useShell();
  const [more, setMore] = useState(false);
  const [changing, setChanging] = useState<{ id: number; ask: string; minutes: number } | null>(null);
  const save = (work: Promise<unknown>) => work.then(() => router.refresh(), (e: unknown) => toast(messageOf(e)));
  const unlog = (id: number) => save(api('DELETE', 'activity', { id }));
  const log = async ({ kind, name, minutes, ask }: (typeof LOGS)[number]) => {
    try {
      const { id } = await api<{ id: number }>('POST', 'activity', { kind, minutes });
      router.refresh();
      toast(`${name}, ${minutes} min added`, { label: 'Change time', run: () => setChanging({ id, ask, minutes }) }, { label: 'Undo', run: () => void unlog(id) });
    } catch (e) {
      toast(messageOf(e));
    }
  };

  const reached = p.hours >= p.goalHours;
  return (
    <main className="wrap">
      <Cheers goals={goals} />
      <h1 className="mb-6">Progress</h1>
      <section className="goal">
        <div><h2>{p.level} → {p.goal}</h2><p className="big num">{hours(p.hours)} <small>of {p.goalHours} h</small></p></div>
        <div>
          {reached ? <Link className={buttonVariants()} href="/settings#goal">Set a new goal</Link>
            : p.finishDay !== null && <p style={{ textAlign: 'right' }}><span className="sm muted">Around</span><br /><span className="text-[length:var(--text-xl)] font-medium">{longDate(p.finishDay)}</span></p>}
        </div>
        <Bar label="Hours goal" value={p.hours} max={p.goalHours} />
      </section>
      <p className="mt-4">
        {reached ? `You put in all ${p.goalHours} hours. Take a level test to see where you are. `
          : p.pace ? `At ${duration(p.pace)} a week, about ${Math.max(1, Math.round(p.goalHours - p.hours))} hours are left. `
          : p.pace === null ? 'A finish date appears after one full week of study. ' : 'There was no study in the last four weeks, so there is no finish date. '}
        {HOURS_NOTE}
      </p>
      <Memory learned={learned} owned={owned} />
      <section className="mt-12">
        <h2>Studied somewhere else?</h2>
        <p className="sm muted mt-1">One tap adds the usual time. You can change it after.</p>
        <div className="log">{LOGS.map((l) => <Button key={l.kind} type="button" variant="secondary" onClick={() => log(l)}><Icon name={KIND[l.kind].icon} />{l.name}<span className="num">{l.minutes} min</span></Button>)}</div>
      </section>
      {p.studied ? (
        <div className="pg">
          <section>
            <h2 className="flamed"><Flame count={p.streak.count} lit={goals.today.done} frozen={p.streak.frozen > 0} />{p.streak.count ? `${p.streak.count}-day streak` : 'No streak yet'}{p.streak.longest > p.streak.count && <span className="sm muted">Longest: {p.streak.longest} days</span>}</h2>
            <Calendar p={p} />
            <div className="lg"><span><i style={{ background: 'var(--green)', borderColor: 'var(--green)' }} />Studied</span><span><i className="frozen" />Frozen</span><span><i />Missed</span></div>
            <Freezes streak={p.streak} />
          </section>
          <section>
            <h2>Hours a week</h2>
            <Weeks p={p} />
            <p className="sm muted mt-4">Weeks start on Saturday. The date shown is the first day.</p>
          </section>
          <section id="badges" style={{ gridColumn: '1/-1' }}>
            <h2>Badges <span className="sm muted num">{goals.badges.filter((b) => b.day !== null).length} of {goals.badges.length}</span></h2>
            <Badges badges={goals.badges} />
          </section>
          {facts.length > 0 && <WordStats facts={facts} />}
          {books.length > 0 && (
            <section style={{ gridColumn: '1/-1' }}>
              <h2>Stories you read</h2>
              <Shelf books={books} />
            </section>
          )}
          <section style={{ gridColumn: '1/-1' }}>
            <h2>Latest study</h2>
            <ul className="rows hist">
              {(more ? p.log : p.log.slice(0, FEW)).map((l) => {
                const { name, icon } = KIND[l.kind];
                const day = l.day === p.today.day ? 'Today' : `${dayName(l.day)} ${dateOf(l.day)}`;
                return (
                  <li key={l.id}>
                    <Icon name={icon} /><span>{name}</span><span className="num">{l.minutes} min</span>
                    {l.kind === 'site' || l.kind === 'library' ? <span /> : <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${name}, ${l.minutes} min, ${day}`} onClick={() => { void unlog(l.id); }}><Icon name="trash" /></Button>}
                    <span className="w">{day}</span>
                  </li>
                );
              })}
            </ul>
            {!more && p.log.length > FEW && <Button type="button" variant="ghost" className="mt-2 -ml-3.5" onClick={() => setMore(true)}>Show more</Button>}
          </section>
        </div>
      ) : (
        <div className="empty" style={{ marginTop: 'var(--s8)' }}><h2>Your streak and weekly hours start today</h2><p className="muted">Study time in the app is counted by itself. Log anything else with one tap.</p></div>
      )}
      {changing && <ChangeTime {...changing} onClose={() => setChanging(null)} onSave={(minutes) => { setChanging(null); void save(api('PATCH', 'activity', { id: changing.id, minutes })); }} />}
    </main>
  );
}

const SAID: Record<DayState, string> = { studied: 'studied', frozen: 'frozen', missed: 'missed', today: 'today', none: '' };

function Calendar({ p }: { p: Progress }) {
  const weeks = Array.from({ length: 5 }, (_, i) => p.days.slice(i * 7, i * 7 + 7));
  return (
    <table className="cal">
      <caption className="sr">Study days, last five weeks</caption>
      <thead><tr>{weeks[0]?.map((d) => <th key={d.day} scope="col">{dayName(d.day)}</th>)}</tr></thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]?.day}>
            {week.map((d) => {
              const now = d.day === p.today.day;
              return <td key={d.day} className={`${d.state === 'studied' ? 'y' : d.state === 'frozen' ? 'f' : d.state === 'none' ? 'off' : ''}${now ? (d.state === 'studied' ? ' t2' : ' t') : ''}`}>{dateOf(d.day)}<span className="sr"> {now ? 'today' : SAID[d.state]}</span></td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Weeks({ p }: { p: Progress }) {
  const most = Math.max(...p.weeks.map((w) => w.minutes), 60);
  return (
    <ol className="bars">
      {p.weeks.map((w) => <li key={w.start}>{w.minutes > 0 && <b className="num">{duration(w.minutes)}</b>}<i style={{ height: Math.max(w.minutes ? 4 : 2, (w.minutes / most) * 173), ...(w.minutes ? {} : { background: 'var(--line)' }) }} />{shortDate(w.start)}</li>)}
    </ol>
  );
}

function ChangeTime({ ask, minutes: from, onClose, onSave }: { ask: string; minutes: number; onClose: () => void; onSave: (minutes: number) => void }) {
  const [minutes, setMinutes] = useState(from);
  const step = (by: number) => setMinutes(Math.min(LONGEST, Math.max(5, minutes + by)));
  return (
    <Modal title={ask} onClose={onClose}>
      <div className="step mt-6 justify-center"><Button type="button" variant="secondary" onClick={() => step(-5)}>Less 5</Button><output className="num">{minutes} min</output><Button type="button" variant="secondary" onClick={() => step(5)}>More 5</Button></div>
      <div className="acts"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" data-first="" onClick={() => onSave(minutes)}>Save</Button></div>
    </Modal>
  );
}
