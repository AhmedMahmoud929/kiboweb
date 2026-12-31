'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { MAX_WORDS } from '@/lib/contract';
import { parseWords } from '@/lib/core/answers';
import { LEARNING_INFO } from '@/lib/languages';
import { normaliseInput } from '@/lib/core/term';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { Key } from '../common';

const DRAFT = 'words-draft';

/** Where words are pasted: on Add words, and as the last step of the first run. */
export function AddWords({ saved, first, skip, onCount }: { saved: { id: string; term: string }[]; first?: boolean; skip?: ReactNode; /** How many are written, each time it changes. */ onCount?: (words: number) => void }) {
  const router = useRouter();
  const { batch, setBatch, learning } = useShell();
  const [text, setText] = useState('');
  // A long list survives closing the page.
  useEffect(() => setText(localStorage.getItem(DRAFT) ?? ''), []);
  const write = (value: string) => { setText(value); setError(''); if (value) localStorage.setItem(DRAFT, value); else localStorage.removeItem(DRAFT); };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const words = parseWords(text);
  useEffect(() => onCount?.(words.length), [words.length, onCount]);
  // The examples can be used as they are.
  const offer = first && !text.trim() ? LEARNING_INFO[learning].examples : null;
  const mine = new Map(saved.map((w) => [normaliseInput(w.term), w.id]));
  const waiting = new Set(batch.cards.flatMap((c) => [normaliseInput(c.input), normaliseInput(c.data?.term ?? '')]));
  const known = words.map(normaliseInput).filter((w) => mine.has(w) || waiting.has(w));
  const fresh = words.length - known.length;
  const over = words.length - MAX_WORDS;
  const ready = fresh > 0 && over <= 0 && !busy;

  const make = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await api('POST', 'words', { text });
      localStorage.removeItem(DRAFT);
      if (first) await api('POST', 'setup', { step: 'done' });
      setBatch(await api('GET', 'batch'));
      router.push('/add/progress');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  useKeys({ 'Ctrl+Enter': make });

  const status = error ? <p className="sm err" role="alert">{error}</p>
    : over > 0 ? <p className="sm err num" role="alert" id="too-many">{words.length} words. Remove {over} to continue.</p>
    : <p className="sm muted num" role="status">{!words.length ? `Paste as many as ${MAX_WORDS} at once.` : known.length ? `${count(words.length, 'word')}, ${fresh} new` : count(words.length, 'word')}</p>;
  return (
    <>
      <div className="mt-6">
        <Label htmlFor="words">Your words</Label>
        <Textarea className={first ? 'text-xl' : 'paste'} id="words" rows={first ? 7 : undefined} lang={learning} dir="ltr" spellCheck={false} autoFocus placeholder={LEARNING_INFO[learning].examples.join('\n')}
          aria-invalid={over > 0 || undefined} aria-describedby={over > 0 ? 'too-many' : undefined} value={text} onChange={(e) => write(e.target.value)} />
      </div>
      {known.length > 0 && over <= 0 && (
        <p className="note mt-3">
          <Icon name="check" />
          <span>
            {known.map((w, i) => (
              <Fragment key={w}>{i > 0 && (i === known.length - 1 ? ' and ' : ', ')}{mine.has(w) ? <Link href={`/words/${mine.get(w)}`}>{w}</Link> : w}</Fragment>
            ))}
            {known.length === 1 ? ' is already in your words, so it will be left out.' : ' are already in your words, so they will be left out.'}
          </span>
        </p>
      )}
      {first && <div className="mt-2 flex items-center justify-between gap-3">{status}{offer && <Button type="button" variant="secondary" onClick={() => write(offer.join('\n'))}>Use these three words</Button>}</div>}
      <div className="foot">
        {first ? skip : status}
        <Button type="button" size={first ? 'lg' : 'default'} disabled={!ready} onClick={make}>
          {over > 0 || !fresh ? 'Make cards' : fresh === 1 ? 'Make 1 card' : `Make ${fresh} cards`}<Key>Ctrl Enter</Key>
        </Button>
      </div>
    </>
  );
}
