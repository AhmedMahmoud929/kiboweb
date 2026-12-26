'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { count, duration } from '@/lib/client/format';
import type { Profile } from '@/lib/contract';
import { LEARNING, LEARNING_INFO, NATIVE, type Learning } from '@/lib/languages';
import { Modal } from '../common';
import { Icon } from '../icon';
import { GoalFields, HOURS_A_LEVEL } from '../settings/fields';
import { LearningPicker, NativePicker } from '../settings/pickers';
import { useLanguages, type OwnOf } from './use-languages';

/** The languages that are not being learned yet. */
export const freeOf = (profiles: Profile[]) => LEARNING.filter((l) => !profiles.some((p) => p.learning === l));

/** A new language, or what is set for one. */
export function EditLanguage({ profiles, of, onClose }: { profiles: Profile[]; /** Without it a new one is made. */ of?: Profile; onClose: () => void }) {
  const { create, edit, remove } = useLanguages();
  const free = freeOf(profiles);
  const native = profiles.find((p) => p.now)?.native ?? 'arz';
  const [own, setOwn] = useState<OwnOf>(() => {
    if (of) { const { learning, native: explains, level, goal, goalHours } = of; return { learning, native: explains, level, goal, goalHours }; }
    return { learning: free.find((l) => l !== native) ?? free[0] ?? 'en', native, level: 'A1', goal: 'A2', goalHours: HOURS_A_LEVEL };
  });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { name } = LEARNING_INFO[own.learning];
  const run = async (work: Promise<unknown>) => {
    setBusy(true);
    try { await work; onClose(); } catch { setBusy(false); }
  };
  // Someone who learns the language that explains needs another one for that.
  const learn = (learning: Learning) => setOwn({ ...own, learning, native: own.native === learning ? NATIVE.find((n) => n !== learning) ?? own.native : own.native });

  if (asking && of) return <DeleteLanguage profile={of} busy={busy} onNo={() => setAsking(false)} onYes={() => void run(remove(of.learning))} />;
  return (
    <Modal title={of ? name : 'New language'} onClose={onClose}>
      <form className="lang-form" onSubmit={(e) => { e.preventDefault(); if (!busy) void run(of ? edit(own) : create(own)); }}>
        {!of && <div><Label htmlFor="new-learning">I want to learn</Label><LearningPicker id="new-learning" value={own.learning} from={free} onChange={learn} /></div>}
        <div><Label htmlFor="new-native">Explain it in</Label><NativePicker id="new-native" value={own.native} learning={own.learning} onChange={(n) => setOwn({ ...own, native: n })} /></div>
        <div className="gl"><GoalFields live ids="new-" value={own} onChange={(g) => setOwn({ ...own, ...g })} /></div>
        {of ? own.native !== of.native && <p className="sm muted">New cards will be explained in it. The ones you have stay as they are.</p> : <p className="sm muted">It gets its own words and hours. The streak and the daily goals are shared.</p>}
        <div className="acts">
          {of && profiles.length > 1 && <Button type="button" variant="ghost" className="mr-auto" disabled={busy} onClick={() => setAsking(true)}><Icon name="trash" />Delete</Button>}
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button aria-busy={busy} disabled={busy}>{of ? 'Save' : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteLanguage({ profile: { learning, words, texts, stories, talks, minutes }, busy, onNo, onYes }: { profile: Profile; busy: boolean; onNo: () => void; onYes: () => void }) {
  const { name } = LEARNING_INFO[learning];
  const gone = [words && count(words, 'word'), texts && count(texts, 'text'), stories && count(stories, 'story', 'stories'), talks && count(talks, 'talk'), minutes && `${duration(minutes)} of study`].filter(Boolean);
  return (
    <Modal alert title={`Delete ${name}?`} onClose={onNo}>
      <div className="mt-4">
        {gone.length > 0 ? <><p>These go with it:</p><ul className="gone">{gone.map((g) => <li key={String(g)} className="num">{g}</li>)}</ul></> : <p>There is nothing in it yet.</p>}
        <p className="sm muted">Your streak and badges stay. A copy of everything is kept in the data folder first.</p>
      </div>
      <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={onNo}>Keep it</Button><Button type="button" variant="destructive" aria-busy={busy} disabled={busy} onClick={onYes}>Delete {name}</Button></div>
    </Modal>
  );
}
