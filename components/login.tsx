'use client';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, messageOf } from '@/lib/client/api';
import { Logotype } from './common';

const LAST = 'kiboweb-account';
/** What one person was writing on this device is not for the next one. */
function keepApart(id: string) {
  if (localStorage.getItem(LAST) !== id) localStorage.clear();
  localStorage.setItem(LAST, id);
}

export function Login() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const signIn = async () => {
    if (busy || !name.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const { id } = await api<{ id: string }>('POST', 'login', { name, password });
      keepApart(id);
      // All of it is loaded anew, now with an account.
      location.assign('/');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
      field.current?.select();
    }
  };
  return (
    <main className="sign-in">
      <span className="brand"><Logotype /></span>
      <h1>Sign in</h1>
      <form onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
        <div><Label htmlFor="name">Name</Label><Input id="name" name="username" autoFocus autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} /></div>
        <div><Label htmlFor="password">Password</Label><Input ref={field} id="password" name="password" type="password" autoComplete="current-password" value={password} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? 'wrong' : undefined} onChange={(e) => { setPassword(e.target.value); setError(''); }} /></div>
        {error && <p className="sm err" role="alert" id="wrong">{error}</p>}
        <Button size="lg" disabled={!name.trim() || !password} aria-busy={busy || undefined}>{busy && <span className="spin" />}Sign in</Button>
      </form>
      <p className="sm muted">Forgot your password? Ask whoever gave you this account for a new one.</p>
    </main>
  );
}
