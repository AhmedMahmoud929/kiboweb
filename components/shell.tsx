'use client';
// What stays alive while moving between pages: the study clock, the cards being made, the messages at the bottom.
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { refreshStudy, startClock } from '@/lib/client/clock';
import { speak } from '@/lib/client/voice';
import type { Batch, Voice } from '@/lib/contract';
import { THEME_COOKIE, type Theme } from '@/lib/theme';
import type { Learning, Native, Tongues } from '@/lib/languages';

export interface ToastAction { label: string; key?: string; run: () => void }
interface Toast { id: number; text: string; actions: ToastAction[] }

interface Shell {
  batch: Batch;
  setBatch: (batch: Batch) => void;
  /** Asks again after words were added somewhere. */
  refreshBatch: () => void;
  /** Words added and not reviewed yet. The same list until one comes or goes. */
  fresh: readonly string[];
  toast: (text: string, ...actions: ToastAction[]) => void;
  /** The language being learned now, and the one that explains. */
  learning: Learning;
  native: Native;
  /** The learner's own language. The same as `native`, unless the learned one explains itself. */
  home: Native;
  voice: Voice;
  /** The name of the account, when KiboWeb runs on a server. Null on one's own computer. */
  account: string | null;
  /** Whether a new badge is heard. */
  sounds: boolean;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /** Reads aloud, in the language being learned now unless told otherwise. */
  say: (text: string, learning?: Learning) => void;
}
const Context = createContext<Shell | null>(null);
export function useShell(): Shell {
  const shell = useContext(Context);
  if (!shell) throw new Error('outside the shell');
  return shell;
}

/** Of these words, the ones to highlight in yellow: a word that was just added is purple until its first review. */
export function useKnownTerms(terms: string[]): string[] {
  const { fresh } = useShell();
  return useMemo(() => terms.filter((term) => !fresh.includes(term)), [terms, fresh]);
}

const TOAST_MS = 6000;
const POLL_MS = 1500;

const isWorking = ({ stopped, cards, photos }: Batch) => photos.left > 0 || (!stopped && cards.some((c) => c.status === 'queued' || c.status === 'making'));

export function Shell({ account, initial, theme: first, voice, sounds, learning, native, home, children }: Tongues & { home: Native; account: string | null; initial: Batch; theme: Theme; voice: Voice; sounds: boolean; children: ReactNode }) {
  const [batch, setBatch] = useState(initial);
  const [toast, setToast] = useState<Toast | null>(null);
  const [theme, keepTheme] = useState(first);
  const path = usePathname();
  const setTheme = useCallback((next: Theme) => {
    keepTheme(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  useEffect(startClock, []);

  const refreshBatch = useCallback(() => void api<Batch>('GET', 'batch').then(setBatch, () => {}), []);
  // The minutes shown on the next page should include this one.
  useEffect(refreshStudy, [path]);
  // A review makes new words old ones, and a word can have been deleted.
  const seen = useRef(path);
  useEffect(() => {
    if (seen.current !== path) refreshBatch();
    seen.current = path;
  }, [path, refreshBatch]);
  // A word noted by the clock, in another window, is there on coming back.
  useEffect(() => {
    window.addEventListener('focus', refreshBatch);
    return () => window.removeEventListener('focus', refreshBatch);
  }, [refreshBatch]);
  const freshKey = batch.fresh.join('\n');
  const fresh = useMemo(() => (freshKey ? freshKey.split('\n') : []), [freshKey]);
  const working = isWorking(batch);
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(refreshBatch, POLL_MS);
    return () => clearInterval(timer);
  }, [working, refreshBatch]);

  const showToast = useCallback((text: string, ...actions: ToastAction[]) => setToast({ id: Date.now(), text, actions }), []);
  const say = useCallback((text: string, language = learning) => speak(text, voice, language), [voice, learning]);
  const value = useMemo(() => ({ account, batch, setBatch, refreshBatch, fresh, toast: showToast, say, learning, native, home, voice, sounds, theme, setTheme }), [account, batch, refreshBatch, fresh, showToast, say, learning, native, home, voice, sounds, theme, setTheme]);

  return (
    <Context value={value}>
      {children}
      {toast && <ToastBox key={toast.id} toast={toast} close={() => setToast(null)} />}
    </Context>
  );
}

function ToastBox({ toast, close }: { toast: Toast; close: () => void }) {
  const [held, setHeld] = useState(false);
  const closeRef = useRef(close);
  useEffect(() => void (closeRef.current = close));
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => closeRef.current(), TOAST_MS);
    return () => clearTimeout(timer);
  }, [held]);
  return (
    <div className="toast" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {toast.text}
      {toast.actions.map((action) => (
        <Button key={action.label} type="button" variant="secondary" onClick={() => { close(); action.run(); }}>{action.label}{action.key && <span className="key" aria-hidden="true">{action.key}</span>}</Button>
      ))}
    </div>
  );
}
