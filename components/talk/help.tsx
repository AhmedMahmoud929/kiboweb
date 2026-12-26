'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import type { TalkIdea, TalkRow } from '@/lib/contract';
import type { How } from '@/lib/core/talk';
import { NATIVE_INFO } from '@/lib/languages';
import { Hear, Mixed, own, Own } from '../common';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { useShell } from '../shell';

/** What to say next, and how to say what is on the learner's mind. */
export function Help({ talk, ideas }: { talk: TalkRow; ideas: TalkIdea[] }) {
  const { learning, native } = talk;
  const { refreshBatch } = useShell();
  const [meaning, setMeaning] = useState('');
  const [found, setFound] = useState<How | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const ask = async () => {
    if (!meaning.trim() || busy) return;
    setBusy(true);
    setProblem('');
    setSaved('');
    try {
      setFound(await api<How>('POST', `talk/${talk.id}/how`, { meaning }));
    } catch (e) {
      setFound(null);
      setProblem(messageOf(e));
    }
    setBusy(false);
  };
  const add = async () => {
    if (!found) return;
    try {
      const { added } = await api<{ added: number }>('POST', 'words', { word: found.term, context: found.say.slice(0, 200) });
      setSaved(added ? 'Its card waits on Today for your check.' : 'You already have it.');
      refreshBatch();
    } catch (e) {
      setSaved(messageOf(e));
    }
  };
  return (
    <section className="helps" aria-label="Help">
      {ideas.length > 0 && <ul>{ideas.map((i) => <li key={i.native}><Own native={native}>{i.native}</Own><span className="muted" lang={learning} dir="ltr">{i.start.replace(/[.…\s]+$/, '')} …</span></li>)}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <label className="sr" htmlFor="meaning">How do I say</label>
        <Input id="meaning" data-first="" {...(meaning ? { dir: 'auto' } : {})} maxLength={200} autoComplete="off" placeholder={`How do I say … (in ${NATIVE_INFO[native].name})`} value={meaning} onChange={(e) => setMeaning(e.target.value)} />
        <Button variant="secondary" disabled={!meaning.trim()} aria-busy={busy}>{busy ? <span className="spin" /> : 'Ask'}</Button>
      </form>
      <div role="status">
        {problem && <p className="sm err">{problem}</p>}
        {found && (
          <div className="how">
            <p><Sentence text={found.say} learning={learning} /><Hear text={found.say} learning={learning} /></p>
            {found.note && <p className="sm muted own" {...own(native)}><Mixed text={found.note} card={talk} /></p>}
            {saved ? <p className="sm muted">{saved}</p> : <Button type="button" variant="ghost" onClick={add}><Icon name="plus" />Add “{found.term}” to my words</Button>}
          </div>
        )}
      </div>
    </section>
  );
}
