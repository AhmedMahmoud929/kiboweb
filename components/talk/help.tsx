'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import type { TalkIdea, TalkRow } from '@/lib/contract';
import type { How } from '@/lib/core/talk';
import { NATIVE_INFO } from '@/lib/languages';
import { Hear, Mixed, Own } from '../common';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { useShell } from '../shell';

/** What to say next, and how to say what is on the learner's mind. */
export function Help({ talk, ideas, onStart, onSay }: { talk: TalkRow; ideas: TalkIdea[]; /** Puts the start of an idea where the learner writes. */ onStart?: (start: string) => void; /** Says a found sentence right away. */ onSay?: (sentence: string) => void }) {
  const { learning, native } = talk;
  const { refreshBatch, home } = useShell();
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
      {ideas.length > 0 && <ul>{ideas.map((i) => { const start = i.start.replace(/[.…\s]+$/, ''); const idea = <><Own still native={native}>{i.native}</Own><span className="muted" lang={learning} dir="ltr">{start} …</span></>; return <li key={i.native}>{onStart ? <button type="button" onClick={() => onStart(`${start} `)}>{idea}</button> : idea}</li>; })}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <label className="sr" htmlFor="meaning">How do I say</label>
        <Input id="meaning" data-first="" {...(meaning ? { dir: 'auto' } : {})} maxLength={200} autoComplete="off" placeholder={`How do I say … (in ${NATIVE_INFO[home].name})`} value={meaning} onChange={(e) => setMeaning(e.target.value)} />
        <Button variant="secondary" disabled={!meaning.trim()} aria-busy={busy}>{busy ? <span className="spin" /> : 'Ask'}</Button>
      </form>
      <div role="status">
        {problem && <p className="sm err">{problem}</p>}
        {found && (
          <div className="how">
            <p><Sentence text={found.say} learning={learning} /><Hear text={found.say} learning={learning} /></p>
            {found.note && <Own native={native} className="sm muted"><Mixed text={found.note} card={talk} /></Own>}
            <div className="row">{onSay && <Button type="button" variant="secondary" onClick={() => onSay(found.say)}><Icon name="mic" />Say it now</Button>}{saved ? <p className="sm muted">{saved}</p> : <Button type="button" variant="ghost" onClick={add}><Icon name="plus" />Add “{found.term}” to my words</Button>}</div>
          </div>
        )}
      </div>
    </section>
  );
}
