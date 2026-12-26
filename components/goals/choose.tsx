'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import { MOST_GOALS, RANGE, type Task, type TaskKind } from '@/lib/core/goals';
import type { Goals } from '@/lib/game-store';
import { Modal, Segmented } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { TASK } from './words';

const GROUPS: { name: string; kinds: TaskKind[] }[] = [
  { name: 'Time', kinds: ['minutes', 'focus'] },
  { name: 'Words', kinds: ['words', 'verbs', 'reviews'] },
  { name: 'Practice', kinds: ['clean', 'aloud', 'talk', 'sentences', 'story', 'episode'] },
];
/** What is ticked for someone who chooses for the first time. */
const FIRST: TaskKind[] = ['minutes', 'words'];

/** The goals of every day: which ones, and how much of each. */
export function ChooseGoals({ goals: { mine, offers, plan }, onClose, onSaved }: { goals: Goals; onClose: () => void; onSaved: (goals: Goals) => void }) {
  const { toast } = useShell();
  const [who, setWho] = useState<'me' | 'app'>('me');
  const [on, setOn] = useState<ReadonlySet<TaskKind>>(new Set(mine?.map((t) => t.kind) ?? FIRST));
  /** As typed. A goal that is taken off keeps its number. */
  const [amounts, setAmounts] = useState(() => {
    const start = Object.fromEntries(offers.map((k) => [k, String(k === 'minutes' ? plan : RANGE[k].start)])) as Partial<Record<TaskKind, string>>;
    for (const t of mine ?? []) start[t.kind] = String(t.target);
    return start;
  });
  const [saving, setSaving] = useState(false);
  const chosen: Task[] = offers.filter((k) => on.has(k)).map((kind) => ({ kind, target: Number(amounts[kind]) }));
  const fits = (t: Task) => t.target >= 1 && t.target <= RANGE[t.kind].most;
  const usable = who === 'app' || (chosen.length > 0 && chosen.every(fits));
  const full = on.size >= MOST_GOALS;

  const put = (body: { goals: Task[] | null; plan?: number }) => api<Goals>('PATCH', 'goals', body).then(onSaved);
  const save = async () => {
    if (!usable || saving) return;
    setSaving(true);
    try {
      await put({ goals: who === 'me' ? chosen : null });
      toast(who === 'me' ? 'These are your daily goals now' : 'KiboWeb picks your goals now', { label: 'Undo', run: () => void put({ goals: mine, plan }).catch((e: unknown) => toast(messageOf(e))) });
      onClose();
    } catch (e) {
      toast(messageOf(e));
      setSaving(false);
    }
  };
  const tick = (kind: TaskKind, ticked: boolean) => { const next = new Set(on); if (ticked) next.add(kind); else next.delete(kind); setOn(next); };
  const row = (kind: TaskKind) => {
    const { icon, name, unit } = TASK[kind];
    const { step, most } = RANGE[kind];
    const ticked = on.has(kind);
    const amount = Number(amounts[kind]);
    const set = (n: number) => setAmounts({ ...amounts, [kind]: String(Math.min(most, Math.max(1, n))) });
    // From 1 the first step goes to 5 and not to 6.
    const less = () => set(Math.ceil(amount / step) * step - step);
    const more = () => set(Math.floor(amount / step) * step + step);
    return (
      <li key={kind}>
        <label><Checkbox checked={ticked} disabled={!ticked && full} onCheckedChange={(v) => tick(kind, v === true)} /><Icon name={icon} /><span>{name}</span></label>
        {ticked && (
          <div className="amount">
            <Button type="button" variant="secondary" size="icon" aria-label={`Less: ${name}`} disabled={amount <= 1} onClick={less}><Icon name="minus" /></Button>
            <span className="of"><Input className="num" aria-label={unit ? `${name}, minutes` : name} aria-invalid={!fits({ kind, target: amount })} inputMode="numeric" maxLength={3} value={amounts[kind]} onChange={(e) => setAmounts({ ...amounts, [kind]: e.target.value.replace(/\D/g, '') })} />{unit && <span>{unit}</span>}</span>
            <Button type="button" variant="secondary" size="icon" aria-label={`More: ${name}`} disabled={amount >= most} onClick={more}><Icon name="plus" /></Button>
          </div>
        )}
      </li>
    );
  };
  const wrong = chosen.find((t) => !fits(t));
  return (
    <Modal title="Your daily goals" onClose={onClose}>
      <form className="choose" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <Segmented label="Who picks the goals" className="who" value={who} onChange={setWho} options={[{ value: 'me', label: 'I choose' }, { value: 'app', label: 'KiboWeb picks' }]} />
        {who === 'app' ? <p className="muted mt-5">Three goals a day, from what is waiting for you: reviews, something to say or read, and new words or time.</p> : (
          <>
            {GROUPS.map(({ name, kinds }) => {
              const here = kinds.filter((k) => offers.includes(k));
              return here.length > 0 && <section key={name}><h3 className="label">{name}</h3><ul>{here.map(row)}</ul></section>;
            })}
          </>
        )}
        <p className={wrong ? 'sm err mt-4' : 'sm muted mt-4'} role="status">
          {who === 'app' ? 'Your streak keeps its own rule.' : wrong ? `${TASK[wrong.kind].name}: a number from 1 to ${RANGE[wrong.kind].most}.` : !chosen.length ? 'Pick at least one.' : full ? `${MOST_GOALS} goals are the most for one day.` : 'The same goals start again every day. Your streak keeps its own rule.'}
        </p>
        <div className="acts"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!usable || saving}>Save goals</Button></div>
      </form>
    </Modal>
  );
}
