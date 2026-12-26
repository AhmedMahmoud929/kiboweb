'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import type { StoryTaste } from '@/lib/contract';
import { useShell } from '../shell';
import { TasteFields } from './taste';

/** Asked once, after stories were unlocked. The first story is written right after it. */
export function StorySetup({ initial }: { initial: StoryTaste }) {
  const router = useRouter();
  const { toast } = useShell();
  const [taste, setTaste] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api('POST', 'stories', { do: 'taste', taste });
      await api('POST', 'stories', { do: 'write' });
      router.push('/stories');
      router.refresh();
    } catch (e) {
      toast(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <main className="wrap">
      <div className="narrow">
        <h1>What do you like to read?</h1>
        <p className="muted mt-2 mb-8">You can change all of this in Settings.</p>
        <TasteFields value={taste} live onChange={setTaste} />
        <div className="mt-10 flex justify-end"><Button type="button" size="lg" aria-busy={busy} onClick={save}>{busy ? <><span className="spin" />Starting</> : 'Write my first story'}</Button></div>
      </div>
    </main>
  );
}
