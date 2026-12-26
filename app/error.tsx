'use client';
import { Button } from '@/components/ui/button';

export default function Failed({ reset }: { reset: () => void }) {
  return <main className="wrap"><div className="empty"><h1>This page didn’t load</h1><p className="muted">Your words are safe. If it happens again, restart KiboWeb in the terminal.</p><Button type="button" autoFocus onClick={reset}>Try again</Button></div></main>;
}
