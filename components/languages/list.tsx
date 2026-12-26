'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { count, duration } from '@/lib/client/format';
import type { Profile } from '@/lib/contract';
import { LEARNING_INFO, NATIVE_INFO } from '@/lib/languages';
import { Icon } from '../icon';
import { Flag } from '../settings/pickers';
import { EditLanguage, freeOf } from './edit';
import { useLanguages } from './use-languages';

/** All languages with what is in them, in Settings. */
export function LanguageList({ profiles }: { profiles: Profile[] }) {
  const { go } = useLanguages();
  const [open, setOpen] = useState<Profile | 'new' | null>(null);
  return (
    <div>
      <ul className="rows langs">
        {profiles.map((p) => {
          const { name, flag } = LEARNING_INFO[p.learning];
          return (
            <li key={p.learning}>
              <Flag of={flag} />
              <div><p><strong>{name}</strong> <span className="muted num">{p.level} → {p.goal}</span></p><p className="sm muted num">{count(p.words, 'word')}, {duration(p.minutes)} of study. Explained in {NATIVE_INFO[p.native].name}.</p></div>
              {p.now ? <span className="sm now"><Icon name="check" />Learning now</span> : <Button type="button" variant="secondary" onClick={() => void go(p.learning)} aria-label={`Learn ${name} now`}>Switch</Button>}
              <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${name}`} title={`Edit ${name}`} onClick={() => setOpen(p)}><Icon name="edit" /></Button>
            </li>
          );
        })}
      </ul>
      {freeOf(profiles).length > 0 && <Button type="button" variant="secondary" className="mt-4" onClick={() => setOpen('new')}><Icon name="plus" />New language</Button>}
      {open && <EditLanguage profiles={profiles} of={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </div>
  );
}
