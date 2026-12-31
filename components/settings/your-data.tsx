'use client';
import { useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { Icon } from '../icon';
import { Modal } from '../common';
import { useShell } from '../shell';

/** A copy of everything in one file, and the way back from it. */
export function YourData() {
  const { account } = useShell();
  const file = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const [state, setState] = useState<'ask' | 'working' | { failed: string } | { before: string }>('ask');
  const done = typeof state === 'object' && 'before' in state ? state.before : null;
  const close = () => { setChosen(null); setState('ask'); };
  const bring = async () => {
    if (!chosen) return;
    setState('working');
    await api<{ before: string }>('POST', 'backup', chosen).then(setState, (e: unknown) => setState({ failed: messageOf(e) }));
  };
  return (
    <section className="sec" id="data">
      <div><h2><Icon name="data" />Your data</h2><p className="sm muted">{account ? 'Everything is kept with your account.' : 'Everything is on this computer only.'} Save a copy now and then, and keep it somewhere else.</p></div>
      <div>
        <div className="flex flex-wrap gap-2">
          <a className={buttonVariants({ variant: 'secondary' })} href="/api/backup" download><Icon name="file" />Save a copy</a>
          <Button type="button" variant="ghost" onClick={() => file.current?.click()}><Icon name="retry" />Bring back a copy</Button>
        </div>
        <p className="sm muted mt-3">A copy has your words, photos, reviews, hours and stories. The sound files of the Studio stay out of it, because they are large. Your keys are never in it.</p>
        <input ref={file} type="file" hidden accept=".zip" onChange={(e) => { setChosen(e.target.files?.[0] ?? null); setState('ask'); e.target.value = ''; }} />
      </div>
      {chosen && (done ? (
        // Every page still shows what was here before, so all of it is loaded again.
        <Modal title="Your copy is back" onClose={() => location.assign('/')}>
          <p className="muted mt-2">What was here before is kept in KiboWeb’s data folder as {done}.</p>
          <div className="acts"><Button type="button" data-first="" onClick={() => location.assign('/')}>Open KiboWeb</Button></div>
        </Modal>
      ) : (
        <Modal alert title="Replace everything with this copy?" onClose={() => state !== 'working' && close()}>
          <p className="muted mt-2">Your words, reviews and hours become what they were in “{chosen.name}”. Your keys stay. What is here now is saved first.</p>
          {typeof state === 'object' && 'failed' in state && <p className="sm err mt-3" role="alert">{state.failed}</p>}
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={close} disabled={state === 'working'}>Keep what I have</Button><Button type="button" variant="destructive" aria-busy={state === 'working' || undefined} onClick={bring}>{state === 'working' ? <><span className="spin" />Bringing it back</> : 'Replace'}</Button></div>
        </Modal>
      ))}
    </section>
  );
}
