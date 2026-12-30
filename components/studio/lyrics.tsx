'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RadioCard, RadioGroup } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import type { Lyrics } from '@/lib/contract';
import { fits as belongs, rightWay } from '@/lib/core/songs';
import { Icon } from '../icon';
import { clockTime } from '../library/words';
import { useShell } from '../shell';

const TYPING_MS = 600;
const PASTED = 'paste';
/** What was chosen: found lyrics, or a text of one's own. */
export interface Chosen { text: string; found: Lyrics | null }

/** Finds the lyrics of a song by its name, and lets the learner choose or paste them. */
export function FindLyrics({ title, artist, seconds, onChoose, onLooking }: { title: string; artist: string; seconds: number | null; onChoose: (chosen: Chosen | null) => void; onLooking?: (looking: boolean) => void }) {
  const { learning } = useShell();
  const [found, setFound] = useState<Lyrics[] | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState('');
  const [pasted, setPasted] = useState('');
  const [tries, setTries] = useState(0);
  const tell = useRef(onChoose);
  useEffect(() => void (tell.current = onChoose));
  const asked = useRef(0);
  // What the learner chose stays when the search runs again, for as long as it is found.
  const own = useRef('');
  const looking = Boolean(title.trim()) && !found;
  useEffect(() => onLooking?.(looking), [looking, onLooking]);

  useEffect(() => {
    if (!title.trim()) return;
    const mine = ++asked.current;
    setError('');
    setFound(null);
    const timer = setTimeout(() => void api<Lyrics[]>('POST', 'studio/lyrics', { title, artist, seconds }).then((list) => {
      if (mine !== asked.current) return;
      setFound(list);
      const [first] = list;
      setPicked((was) => (was === PASTED || (own.current === was && list.some((l) => String(l.id) === was)) ? was : first ? String(first.id) : ''));
    }, (e: unknown) => { if (mine === asked.current) { setFound([]); setError(messageOf(e)); } }), TYPING_MS);
    return () => clearTimeout(timer);
  }, [title, artist, seconds, tries]);
  useEffect(() => {
    const one = found?.find((l) => String(l.id) === picked);
    tell.current(picked === PASTED ? (pasted.trim() ? { text: pasted, found: null } : null) : one ? { text: one.text, found: one } : null);
  }, [found, picked, pasted]);

  const fits = (l: Lyrics) => belongs(l, seconds);
  const about = (l: Lyrics) => [l.album, clockTime(l.seconds), l.timed ? (fits(l) ? null : 'another length, so its times may not fit') : 'without times, so they can’t follow the song'].filter(Boolean).join(', ');
  return (
    <div className="find-lyrics">
      {!title.trim() ? <p className="sm muted">Write the name of the song, and its lyrics are looked for.</p>
        : !found ? <p className="sm muted flex items-center gap-2" role="status"><span className="spin" />Looking for the lyrics</p>
        : (
          <>
            {error ? <p className="sm err" role="alert">{error} <button type="button" className="link" onClick={() => setTries(tries + 1)}>Try again</button></p>
              : !found.length && <p className="sm muted" role="status">No lyrics were found under this name. Check how it is written, or paste them.</p>}
            <RadioGroup aria-label="Lyrics" value={picked} onValueChange={(id) => { own.current = id; setPicked(id); }}>
              {found.map((l, i) => (
                <RadioCard key={l.id} value={String(l.id)} className="lyric">
                  <span><b lang={learning}>{l.title}</b><span className="sm muted num">{[l.artist, about(l)].filter(Boolean).join(', ')}</span></span>
                  {i === 0 && fits(l) && <span className="standing on"><Icon name="check" />Best match</span>}
                </RadioCard>
              ))}
              <RadioCard value={PASTED} className="lyric"><span><b>Paste them myself</b><span className="sm muted">With times like [01:23.45] they follow the song</span></span></RadioCard>
            </RadioGroup>
          </>
        )}
      {picked === PASTED && <Textarea aria-label="Lyrics" lang={learning} dir="ltr" rows={8} spellCheck={false} placeholder="Paste the lyrics here" value={pasted} onChange={(e) => setPasted(e.target.value)} />}
    </div>
  );
}

/** Choosing other lyrics for a song that is already here. */
export function OtherLyrics({ title, artist, seconds, onUse, onCancel }: { title: string; artist: string; seconds: number | null; onUse: (text: string, name: { title: string; artist: string }) => void; onCancel?: () => void }) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  return (
    <>
      <FindLyrics title={title} artist={artist} seconds={seconds} onChoose={setChosen} />
      <div className="acts">{onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}<Button type="button" disabled={!chosen} onClick={() => chosen && onUse(chosen.text, rightWay({ title, artist }, chosen.found))}>Use these lyrics</Button></div>
    </>
  );
}
