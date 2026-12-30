'use client';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { api, messageOf } from '@/lib/client/api';
import { useShell } from '../shell';

/** One thing the learner says about an episode by hand: what was done outside KiboWeb, or before it was counted. */
export function Mark({ id, what, on: first, onChange }: { id: string; what: 'finished' | 'shadowed'; on: boolean; onChange?: (on: boolean) => void }) {
  const { toast } = useShell();
  const [on, setOn] = useState(first);
  useEffect(() => setOn(first), [first]);
  const change = (next: boolean) => {
    setOn(next);
    api('POST', `library/${id}`, { do: `mark-${what}`, on: next }).then(() => onChange?.(next), (e: unknown) => { setOn(!next); toast(messageOf(e)); });
  };
  return <label className="mark-it"><Checkbox checked={on} onCheckedChange={(next) => change(next === true)} />{what === 'finished' ? 'I finished it' : 'I shadowed it'}</label>;
}

export const Marks = ({ id, finished, shadowed, onFinished }: { id: string; finished: boolean; shadowed: boolean; onFinished: (on: boolean) => void }) => (
  <><Mark id={id} what="finished" on={finished} onChange={onFinished} /><Mark id={id} what="shadowed" on={shadowed} /></>
);
