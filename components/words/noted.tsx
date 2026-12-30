'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { Batch, Note } from '@/lib/contract';
import { Icon } from '../icon';
import { useShell } from '../shell';

/** The words written down during the day. The ticked ones get a card, the others stay for later. */
export function Noted({ notes }: { notes: Note[] }) {
  const { setBatch, toast, learning } = useShell();
  // What was unticked is kept, so that a word that comes in meanwhile is ticked.
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  if (!notes.length) return null;
  const fresh = notes.filter((n) => !n.have);
  const chosen = fresh.filter((n) => !off.includes(n.id));
  const tell = async (action: object, done?: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      setBatch(await api<Batch>('POST', 'notes', action));
      done?.();
    } catch (e) {
      toast(messageOf(e));
    }
    setBusy(false);
  };
  const make = () => tell({ do: 'make', ids: chosen.map((n) => n.id) }, () => toast(`Making ${count(chosen.length, 'card')}.`));
  const remove = (note: Note) => tell({ do: 'remove', ids: [note.id] }, () => toast(`“${note.text}” is off the list.`, { label: 'Undo', run: () => void tell({ do: 'put', notes: [{ text: note.text, at: note.at }] }) }));
  return (
    <section className="waiting noted" aria-labelledby="noted">
      <div className="wait-top">
        <div><h2 id="noted">{count(notes.length, 'word')} you noted</h2><p className="sm muted">{fresh.length ? 'Tick the ones you want to learn. The others stay here.' : 'You have all of them already.'}</p></div>
        {fresh.length > 1 && <Button type="button" variant="ghost" onClick={() => setOff(chosen.length ? fresh.map((n) => n.id) : [])}>{chosen.length ? 'Untick all' : 'Tick all'}</Button>}
        {fresh.length > 0 && <Button type="button" disabled={busy || !chosen.length} onClick={make}><Icon name="plus" />{chosen.length ? `Make ${count(chosen.length, 'card')}` : 'Make cards'}</Button>}
      </div>
      <ul className="rows">
        {notes.map((n) => (
          <li key={n.id}>
            <label>
              <Checkbox disabled={!!n.have} checked={!n.have && !off.includes(n.id)} onCheckedChange={(on) => setOff((was) => (on === true ? was.filter((id) => id !== n.id) : [...was, n.id]))} />
              <b lang={learning} dir="auto">{n.text}</b>
              {n.have && <Badge><Icon name="check" />You have it already</Badge>}
            </label>
            <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label={`Take ${n.text} off the list`} title="Take it off the list" onClick={() => remove(n)}><Icon name="x" /></Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
