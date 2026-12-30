'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { api, messageOf } from '@/lib/client/api';
import { readFile, sendFile, type FileFacts } from '@/lib/client/songs';
import { videoId } from '@/lib/core/cues';
import { lyricsId, rightWay } from '@/lib/core/songs';
import { Icon } from '../icon';
import { clockTime } from '../library/words';
import { Cover } from './cover';
import { FindLyrics, type Chosen } from './lyrics';

type Source = { file: File; facts: FileFacts; picture: string | null } | { video: string };

/** Brings a song: a video that stays on YouTube, or a file from this computer. `first` is for an empty Studio. */
export function NewSong({ first = false }: { first?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [lyrics, setLyrics] = useState<Chosen | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<'reading' | 'out' | 'keep' | null>(null);
  const [looking, setLooking] = useState(false);
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const file = source && 'file' in source ? source : null;
  const picture = file?.picture ?? null;
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture); }, [picture]);

  const open = async (chosen: File | undefined) => {
    if (!chosen || busy) return;
    setBusy('reading');
    setError('');
    const facts = await readFile(chosen).catch(() => null);
    setBusy(null);
    if (!facts) return setError(`“${chosen.name}” can’t be played here. Choose an MP3, M4A, WAV, FLAC or OGG file.`);
    // The file of a video that is already here: its names were seen, and maybe corrected.
    const named = source && 'video' in source && title.trim();
    if (!named) { setTitle(facts.title); setArtist(facts.artist); }
    setSource({ file: chosen, facts, picture: facts.cover && URL.createObjectURL(facts.cover) });
  };
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);
  const paste = (text: string) => {
    setLink(text);
    setError('');
    const video = videoId(text);
    if (!video) return void (text.trim().length > 12 && setError('That isn’t a link to a YouTube video.'));
    setSource({ video });
    setNaming(true);
    const mine = new AbortController();
    asking.current = mine;
    // Without an answer the name is written by hand.
    void api<{ title: string; artist: string }>('POST', 'studio/video', { link: text }, mine.signal).catch(() => null).then((named) => {
      if (mine.signal.aborted) return;
      setNaming(false);
      if (named) { setTitle(named.title); setArtist(named.artist); }
    });
  };
  const drop = (e: DragEvent) => { setOver(false); if (e.dataTransfer.files[0]) { e.preventDefault(); void open(e.dataTransfer.files[0]); } };
  const again = () => { asking.current?.abort(); setNaming(false); setSource(null); setLink(''); setTitle(''); setArtist(''); setLyrics(null); setError(''); };
  // A link to lyrics in the place of the name brings the name with it.
  const choose = useCallback((chosen: Chosen | null) => {
    setLyrics(chosen);
    if (chosen?.found && lyricsId(title)) { setTitle(chosen.found.title); setArtist(chosen.found.artist); }
    else if (chosen?.found) { const right = rightWay({ title, artist }, chosen.found); setTitle(right.title); setArtist(right.artist); }
  }, [title, artist]);

  // The lyrics may still be on their way when a button is pressed: the song waits for them.
  useEffect(() => { if ((busy === 'out' || busy === 'keep') && !looking && !saving.current) { saving.current = true; void save(busy); } });
  const start = (then: 'out' | 'keep') => { if (source && !busy && title.trim()) { setError(''); setBusy(then); } };
  const save = async (then: 'out' | 'keep') => {
    let id = '';
    try {
      ({ id } = await api<{ id: string }>('POST', 'studio', { ...rightWay({ title, artist }, lyrics?.found), seconds: file?.facts.seconds ?? lyrics?.found?.seconds ?? 0, video: file ? null : link, lyrics: lyrics?.text ?? '' }));
      if (file) {
        await sendFile(id, 'sound', file.file, file.facts.type);
        // A song without its picture is still a song.
        if (file.facts.cover) await sendFile(id, 'cover', file.facts.cover, '').catch(() => {});
      }
      if (then === 'out') location.assign(`/studio/${id}/voice`);
      else router.push(`/song/${id}`);
    } catch (e) {
      if (id) await api('DELETE', `studio/${id}`).catch(() => {});
      setError(messageOf(e));
      saving.current = false;
      setBusy(null);
    }
  };

  const act = (then: 'out' | 'keep', name: string, second = false) => (
    <Button type="button" size="lg" variant={second ? 'secondary' : 'default'} disabled={!title.trim() || busy !== null} aria-busy={busy === then || undefined} onClick={() => start(then)}>{busy === then && <span className="spin" />}{name}</Button>
  );
  return (
    <main className={over ? 'wrap narrow new-song over-it' : 'wrap narrow new-song'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={drop}>
      {!first && <Link className={buttonVariants({ variant: 'ghost', className: 'mb-3 -ml-3.5' })} href="/studio"><Icon name="left" />Studio</Link>}
      <h1>{first ? 'Learn from the songs you love' : 'Add a song'}</h1>
      <input ref={input} type="file" hidden accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      {!source ? (
        <>
          <p className="muted mt-2">Follow it line by line with its lyrics, or take the music out and keep only the voice.</p>
          <div className="song-link">
            <Label htmlFor="video">YouTube link</Label>
            <Input id="video" inputMode="url" autoComplete="off" autoFocus={!first} placeholder="Paste the link of a song" value={link} onChange={(e) => paste(e.target.value)} />
          </div>
          <div className="file-row">
            {busy === 'reading' ? <span className="spin" role="status" aria-label="Opening the file" /> : <Icon name="music" />}
            <span><b>Or drop a song file here</b><span className="sm muted">MP3, M4A, WAV, FLAC or OGG. It stays on this computer.</span></span>
            <Button type="button" variant="secondary" disabled={busy !== null} onClick={() => input.current?.click()}><Icon name="upload" />Choose a file</Button>
          </div>
        </>
      ) : (
        <>
          <div className="song-card">
            <Cover song={{ title, cover: picture, video: 'video' in source ? source.video : null }} />
            <div className="grid gap-4">
              {naming ? <div className="grid gap-4" role="status" aria-label="Looking for the name of the song"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : (
                <>
                  <div><Label htmlFor="title">Song</Label><Input id="title" value={title} maxLength={200} autoFocus={!title} placeholder="Its name, or a link to its lyrics on lrclib.net" onChange={(e) => setTitle(e.target.value)} /></div>
                  <div><Label htmlFor="artist">Artist</Label><Input id="artist" value={artist} maxLength={200} onChange={(e) => setArtist(e.target.value)} /></div>
                </>
              )}
              <p className="sm muted num">{file ? `${file.file.name}, ${clockTime(file.facts.seconds)}` : 'From YouTube'} <button type="button" className="link" disabled={busy !== null} onClick={again}>Choose another</button></p>
              <div className="acts">{file ? <>{act('out', 'Take the music out')}{act('keep', 'Keep the music', true)}</> : act('keep', 'Play it with lyrics')}</div>
              {!file && <p className="sm muted music-stays">The music stays in. To take it out, drop the song’s file here.</p>}
            </div>
          </div>
          <section><h2>Lyrics</h2><FindLyrics title={title} artist={artist} seconds={file?.facts.seconds ?? null} onChoose={choose} onLooking={setLooking} /></section>
        </>
      )}
      {error && <p className="sm err mt-4" role="alert">{error}</p>}
    </main>
  );
}
