'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { count } from '@/lib/client/format';
import type { Profile } from '@/lib/contract';
import { LEARNING_INFO, type Learning } from '@/lib/languages';
import { Icon } from '../icon';
import { Flag } from '../settings/pickers';
import { EditLanguage, freeOf } from './edit';
import { useLanguages } from './use-languages';

/** The language being learned, on every page: another one is one click away. */
export function LanguageMenu({ profiles }: { profiles: Profile[] }) {
  const { go } = useLanguages();
  const [open, setOpen] = useState<'new' | 'edit' | null>(null);
  const now = profiles.find((p) => p.now);
  if (!now) return null;
  const { name, flag } = LEARNING_INFO[now.learning];
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" className="lang" aria-label={`Learning ${name}. Change the language`}><Flag of={flag} /><span className="t">{name}</span><Icon name="down" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-64">
          <DropdownMenuLabel>I’m learning</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={now.learning} onValueChange={(l) => void go(l as Learning)}>
            {profiles.map(({ learning, words, level }) => (
              <DropdownMenuRadioItem key={learning} value={learning}>
                <span className="logoed"><Flag of={LEARNING_INFO[learning].flag} /><span>{LEARNING_INFO[learning].name} <span className="muted">{level}</span></span></span>
                <span className="end num">{count(words, 'word')}{learning === now.learning && <Icon name="check" />}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOpen('edit')}><Icon name="edit" />Edit {name}</DropdownMenuItem>
          {freeOf(profiles).length > 0 && <DropdownMenuItem onSelect={() => setOpen('new')}><Icon name="plus" />New language</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {open && <EditLanguage profiles={profiles} of={open === 'edit' ? now : undefined} onClose={() => setOpen(null)} />}
    </>
  );
}
