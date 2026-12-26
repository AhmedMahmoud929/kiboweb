'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { count, duration } from '@/lib/client/format';
import type { Profile } from '@/lib/contract';
import { anotherThan, LEARNING, LEARNING_INFO, NATIVE_INFO, type Learning } from '@/lib/languages';
import { Modal } from '../common';
import { Icon } from '../icon';
import { GoalFields, HOURS_A_LEVEL } from '../settings/fields';
import { ExplainsPicker, LearningPicker } from '../settings/pickers';
import { useLanguages, type OwnOf } from './use-languages';

/** The languages that are not being learned yet. */
export const freeOf = (profiles: Profile[]) => LEARNING.filter((l) => !profiles.some((p) => p.learning === l));

/** A new language, or what is set for one. */
export function EditLanguage({ profiles, of, onClose }: { profiles: Profile[]; /** Without it a new one is made. */ of?: Profile; onClose: () => void }) {
  const { create, edit, remove } = useLanguages();
  const free = freeOf(profiles);
  // A new language begins in the learner's own.
  const home = profiles.find((p) => p.now)?.home ?? 'arz';
  const [own, setOwn] = useState<OwnOf>(() => {
    if (of) { const { learning, native, home: mine, level, goal, goalHours } = of; return { learning, native, home: mine, level, goal, goalHours }; }
    const learning = free.find((l) => l !== home) ?? free[0] ?? 'en';
    return { learning, native: anotherThan(learning, home), home: anotherThan(learning, home), level: 'A1', goal: 'A2', goalHours: HOURS_A_LEVEL };
  });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { name } = LEARNING_INFO[own.learning];
  const run = async (work: Promise<unknown>) => {
    setBusy(true);
    try { await work; onClose(); } catch { setBusy(false); }
  };
  // A language that explained itself was the other one.
  const learn = (learning: Learning) => { const mine = anotherThan(learning, own.home); setOwn({ ...own, learning, native: own.native === own.learning ? learning : anotherThan(learning, own.native), home: mine }); };

  const changed = own.native === own.learning ? `The cards you have switch too: they already have their ${name}. Only some notes stay in ${NATIVE_INFO[of?.native ?? own.home].name}.`
    : of?.native === of?.learning ? 'New cards will be explained in it. Cards you made before switch back to it, newer ones stay as they are.' : 'New cards will be explained in it. The ones you have stay as they are.';

  if (asking && of) return <DeleteLanguage profile={of} busy={busy} onNo={() => setAsking(false)} onYes={() => void run(remove(of.learning))} />;
  return (
    <Modal title={of ? name : 'New language'} onClose={onClose}>
      <form className="lang-form" onSubmit={(e) => { e.preventDefault(); if (!busy) void run(of ? edit(own) : create(own)); }}>
        {!of && <div><Label htmlFor="new-learning">I want to learn</Label><LearningPicker id="new-learning" value={own.learning} from={free} onChange={learn} /></div>}
        <ExplainsPicker id="new-native" value={own} learning={own.learning} onChange={(e) => setOwn({ ...own, ...e })} />
        <div className="gl"><GoalFields live ids="new-" value={own} onChange={(g) => setOwn({ ...own, ...g })} /></div>
        {of ? own.native !== of.native && <p className="sm muted">{changed}</p> : <p className="sm muted">It gets its own words and hours. The streak and the daily goals are shared.</p>}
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
