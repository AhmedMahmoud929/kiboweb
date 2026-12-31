'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, messageOf } from '@/lib/client/api';
import { Modal } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';

/** Only on a server, where each person has an account. */
export function Account({ name }: { name: string }) {
  const { toast } = useShell();
  const [changing, setChanging] = useState(false);
  const signOut = () => api('DELETE', 'account').then(() => location.assign('/login'), (e: unknown) => toast(messageOf(e)));
  return (
    <section className="sec" id="account">
      <div><h2><Icon name="user" />Account</h2><p className="sm muted">Your words, progress and keys belong to this account.</p></div>
      <div>
        <p>Signed in as <b className="font-medium"><bdi>{name}</bdi></b></p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setChanging(true)}><Icon name="key" />Change password</Button>
          <Button type="button" variant="ghost" onClick={signOut}>Sign out</Button>
        </div>
      </div>
      {changing && <ChangePassword name={name} onClose={() => setChanging(false)} />}
    </section>
  );
}

function ChangePassword({ name, onClose }: { name: string; onClose: () => void }) {
  const { toast } = useShell();
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = () => {
    if (busy || !old || !next) return;
    setBusy(true);
    api('PATCH', 'account', { old, next }).then(() => { onClose(); toast('Password changed. Your other devices have to sign in again'); }, (e: unknown) => { setError(messageOf(e)); setBusy(false); });
  };
  return (
    <Modal title="Change password" onClose={onClose}>
      <form className="lang-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />
        <div><Label htmlFor="old">Password now</Label><Input id="old" type="password" autoComplete="current-password" data-first="" value={old} onChange={(e) => { setOld(e.target.value); setError(''); }} /></div>
        <div><Label htmlFor="next">New password</Label><Input id="next" type="password" autoComplete="new-password" aria-describedby="next-note" value={next} onChange={(e) => { setNext(e.target.value); setError(''); }} />
          <p className={error ? 'sm err mt-2' : 'sm muted mt-2'} role={error ? 'alert' : undefined} id="next-note">{error || 'At least 8 characters.'}</p></div>
        <div className="acts"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!old || !next} aria-busy={busy || undefined}>{busy && <span className="spin" />}Change it</Button></div>
      </form>
    </Modal>
  );
}
