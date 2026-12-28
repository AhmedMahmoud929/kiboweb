'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, messageOf } from '@/lib/client/api';
import { sendFile } from '@/lib/client/songs';
import type { CoverFound, Song } from '@/lib/contract';
import { coverAt } from '@/lib/core/covers';
import { Icon } from '../icon';

/** Looks for the cover of a song that has none. A song without it is still a song, so nothing is said when it fails. */
export const findCover = (id: string): Promise<string | null> => api<{ cover: string | null }>('POST', `studio/${id}`, { do: 'find-cover' }).then(({ cover }) => cover, () => null);

/** Gets the covers of songs that have none, while the list is open. */
export function MissingCovers({ ids }: { ids: string[] }) {
  const router = useRouter();
  const all = ids.join(' ');
  useEffect(() => {
    for (const id of all.split(' ').filter(Boolean)) void findCover(id).then((cover) => cover && router.refresh());
  }, [all, router]);
  return null;
}

/** The covers of the albums a song is on, or a picture of the learner's own. */
export function ChooseCover({ song: { id, title, artist, seconds }, onDone }: { song: Song; onDone: (cover: string) => void }) {
  const [name, setName] = useState(title);
  const [by, setBy] = useState(artist);
  const [asked, setAsked] = useState({ title, artist });
  const [found, setFound] = useState<CoverFound[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const own = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let here = true;
    setFound(null);
    setError('');
    api<CoverFound[]>('POST', 'studio/covers', { ...asked, seconds }).then((list) => { if (here) setFound(list); }, (e: unknown) => { if (here) { setFound([]); setError(messageOf(e)); } });
    return () => { here = false; };
  }, [asked, seconds]);

  const search = (e: FormEvent) => { e.preventDefault(); if (name.trim()) setAsked({ title: name, artist: by }); };
  const use = async (which: string, get: () => Promise<{ cover: string }>) => {
    if (busy) return;
    setBusy(which);
    setError('');
    try { onDone((await get()).cover); } catch (e) { setError(messageOf(e)); setBusy(''); }
  };
  const gone = (group: string) => setFound((list) => list && list.filter((c) => c.group !== group));

  return (
    <div className="choose-cover">
      <form onSubmit={search}>
        <div><Label htmlFor="cover-title">Song</Label><Input id="cover-title" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></div>
        <div><Label htmlFor="cover-artist">Artist</Label><Input id="cover-artist" value={by} maxLength={200} onChange={(e) => setBy(e.target.value)} /></div>
        <Button type="submit" variant="secondary" disabled={!name.trim() || !found}><Icon name="search" />Search</Button>
      </form>
      {!found ? <p className="sm muted flex items-center gap-2" role="status"><span className="spin" />Looking for its albums. This can take a few seconds.</p>
        : !found.length ? !error && <p className="sm muted" role="status">No cover was found under this name. Check how it is written, or use a picture of your own.</p>
        : (
          <ul className="covers">
            {found.map((c) => (
              <li key={c.group}>
                <button type="button" disabled={busy !== ''} aria-busy={busy === c.group || undefined} onClick={() => void use(c.group, () => api('POST', `studio/${id}`, { do: 'cover', release: c.release, group: c.group }))}>
                  <Found cover={c} onGone={() => gone(c.group)} />
                  <b>{c.title}</b>{c.year && <span className="sm muted num">{c.year}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      {error && <p className="sm err" role="alert">{error}</p>}
      <div className="acts">
        <Button type="button" variant="secondary" disabled={busy !== ''} aria-busy={busy === 'own' || undefined} onClick={() => own.current?.click()}><Icon name="upload" />Use my own picture</Button>
        <input ref={own} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void use('own', () => sendFile<{ cover: string }>(id, 'cover', file, '')); }} />
      </div>
    </div>
  );
}

/** An album without any picture leaves the list. */
function Found({ cover, onGone }: { cover: CoverFound; onGone: () => void }) {
  const [at, setAt] = useState(0);
  const urls = coverAt(cover, 250);
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="cover"><Icon name="music" /><img key={at} src={urls[at]} alt="" decoding="async" onError={() => (at + 1 < urls.length ? setAt(at + 1) : onGone())} /></span>;
}
