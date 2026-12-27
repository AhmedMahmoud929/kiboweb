'use client';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/client/api';
import { duration } from '@/lib/client/format';
import { CEFR, MAX_DAILY, type Cefr, type Job, type ProviderId, type Settings } from '@/lib/contract';
import { MOST_CARDS } from '@/lib/core/limits';
import { PROVIDER_INFO, type Model } from '@/lib/providers';
import { Segmented } from '../common';

const DAILY = [10, 20, 30, 45, 60, 120];
export const HOURS_A_LEVEL = 200;
export const LEVEL_NAMES: Record<Cefr, string> = { A1: 'Beginner', A2: 'Elementary', B1: 'Intermediate', B2: 'Upper intermediate', C1: 'Advanced', C2: 'Like a native' };
export const levelsAbove = (level: Cefr) => CEFR.slice(CEFR.indexOf(level) + 1);

function LevelPicker({ id, value, levels, onChange }: { id: string; value: Cefr; levels: readonly Cefr[]; onChange: (level: Cefr) => void }) {
  return (
    <Select value={value} onValueChange={(l) => onChange(l as Cefr)}>
      <SelectTrigger id={id}><SelectValue>{value}</SelectValue></SelectTrigger>
      <SelectContent>{levels.map((l) => <SelectItem key={l} value={l} side={LEVEL_NAMES[l]}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/** A whole number with its unit, saved when the field is left, or while typing when `live`. */
function Amount({ id, label, unit, value, min, max, live, onChange }: { id: string; label?: string; live?: boolean; unit: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState(String(value));
  useEffect(() => setTyped(String(value)), [value]);
  const fits = (text: string) => text !== '' && Number(text) >= min && Number(text) <= max;
  const save = () => {
    if (!fits(typed)) setTyped(String(value));
    else if (Number(typed) !== value) onChange(Number(typed));
  };
  const type = (text: string) => {
    setTyped(text);
    if (live && fits(text)) onChange(Number(text));
  };
  return <div className="unit"><Input className="num" id={id} aria-label={label} inputMode="numeric" value={typed} onChange={(e) => type(e.target.value.replace(/\D/g, ''))} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && save()} /><span>{unit}</span></div>;
}

/** How many cards a day brings, at most. */
export const CardsADay = (props: { id: string; value: number; onChange: (cards: number) => void }) => <Amount {...props} unit="a day" min={0} max={MOST_CARDS} />;

export const Hours = (props: { id: string; live?: boolean; value: number; onChange: (hours: number) => void }) => <Amount {...props} unit="hours" min={1} max={5000} />;

type Goal = Pick<Settings, 'level' | 'goal' | 'goalHours'>;
export function GoalFields({ value, live, ids = '', onChange }: { value: Goal; /** Counts while typing. */ live?: boolean; /** Before the ids, when there are two on a page. */ ids?: string; onChange: (goal: Goal) => void }) {
  const setLevel = (level: Cefr) => onChange({ ...value, level, goal: levelsAbove(level).includes(value.goal) ? value.goal : levelsAbove(level)[0] ?? 'C2' });
  return (
    <>
      <div><Label htmlFor={`${ids}level`}>From</Label><LevelPicker id={`${ids}level`} value={value.level} levels={CEFR.slice(0, -1)} onChange={setLevel} /></div>
      <div><Label htmlFor={`${ids}goal-level`}>To</Label><LevelPicker id={`${ids}goal-level`} value={value.goal} levels={levelsAbove(value.level)} onChange={(goal) => onChange({ ...value, goal })} /></div>
      <div><Label htmlFor={`${ids}hours`}>Hours to get there</Label><Hours live={live} id={`${ids}hours`} value={value.goalHours} onChange={(goalHours) => onChange({ ...value, goalHours })} /></div>
    </>
  );
}

const OTHER = 0;
/** The time to study every day: a usual one, or any other up to ten hours. */
export function Daily({ value, live, onChange }: { value: number; live?: boolean; onChange: (minutes: number) => void }) {
  const [open, setOpen] = useState(false);
  const other = open || !DAILY.includes(value);
  // The two fields stay when what was typed happens to be a usual time.
  const set = (minutes: number) => { setOpen(true); onChange(Math.min(Math.max(minutes, 1), MAX_DAILY)); };
  return (
    <>
      <Segmented label="Study a day" className="many" value={other ? OTHER : value} options={[...DAILY.map((m) => ({ value: m, label: duration(m) })), { value: OTHER, label: 'Other' }]}
        onChange={(m) => { setOpen(m === OTHER); if (m !== OTHER) onChange(m); }} />
      {other && (
        <div className="mt-3 grid max-w-[300px] grid-cols-2 gap-3">
          <Amount live={live} id="daily-hours" label="Hours a day" unit="h" value={Math.floor(value / 60)} min={0} max={MAX_DAILY / 60} onChange={(h) => set(h * 60 + (value % 60))} />
          <Amount live={live} id="daily-minutes" label="Minutes a day" unit="min" value={value % 60} min={0} max={59} onChange={(m) => set(value - (value % 60) + m)} />
        </div>
      )}
    </>
  );
}

export interface Models { models: Model[]; defaults: Record<Job, string> }
/** The models a provider offers. Starts with the known ones, then with what the service answers. */
export function useModels(provider: ProviderId, again: unknown = 0): Models {
  const [found, setFound] = useState<(Models & { provider: ProviderId }) | null>(null);
  useEffect(() => {
    if (provider === 'claude-code') return;
    const stop = new AbortController();
    api<Models>('GET', `settings/models?provider=${provider}`, undefined, stop.signal).then((m) => setFound({ ...m, provider }), () => {});
    return () => stop.abort();
  }, [provider, again]);
  return found?.provider === provider ? found : PROVIDER_INFO[provider];
}
