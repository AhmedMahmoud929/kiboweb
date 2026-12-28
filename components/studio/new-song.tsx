'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, messageOf } from '@/lib/client/api';
import { readFile, sendFile, type FileFacts } from '@/lib/client/songs';
import { videoId } from '@/lib/core/cues';
import { lyricsId } from '@/lib/core/songs';
import { Icon } from '../icon';
import { clockTime } from '../library/words';
import { Cover } from './cover';
import { FindLyrics, type Chosen } from './lyrics';

type Source = { file: File; facts: FileFacts; picture: string | null } | { video: string };

/** Brings a song: a file from this computer, or a video that stays on YouTube. `first` is for an empty Studio. */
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
  const [error, setError] = useState('');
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
    setTitle(facts.title);
    setArtist(facts.artist);
    setSource({ file: chosen, facts, picture: facts.cover && URL.createObjectURL(facts.cover) });
  };
  const paste = (text: string) => {
    setLink(text);
    setError('');
    const video = videoId(text);
    if (video) setSource({ video });
    else if (text.trim().length > 12) setError('That isn’t a link to a YouTube video.');
  };
  const drop = (e: DragEvent) => { setOver(false); if (e.dataTransfer.files[0]) { e.preventDefault(); void open(e.dataTransfer.files[0]); } };
  const again = () => { setSource(null); setLink(''); setTitle(''); setArtist(''); setLyrics(null); setError(''); };
  // A link to lyrics in the place of the name brings the name with it.
  const choose = useCallback((chosen: Chosen | null) => {
    setLyrics(chosen);
    if (chosen?.found && lyricsId(title)) { setTitle(chosen.found.title); setArtist(chosen.found.artist); }
  }, [title]);

  const save = async (then: 'out' | 'keep') => {
    if (!source || busy || !title.trim()) return;
    setBusy(then);
    setError('');
    let id = '';
    try {
      ({ id } = await api<{ id: string }>('POST', 'studio', { title, artist, seconds: file?.facts.seconds ?? lyrics?.found?.seconds ?? 0, video: file ? null : link, lyrics: lyrics?.text ?? '' }));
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
      setBusy(null);
    }
  };

  return (
    <main className="wrap narrow new-song">
      {!first && <Link className={buttonVariants({ variant: 'ghost', className: 'mb-3 -ml-3.5' })} href="/studio"><Icon name="left" />Studio</Link>}
      <h1>{first ? 'Learn from the songs you love' : 'Add a song'}</h1>
      <p className="muted mt-2">KiboWeb takes the music out and keeps the voice, then follows it with the lyrics, line by line.</p>
      {!source ? (
        <>
          <div className={over ? 'drop over-it' : 'drop'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
            {busy === 'reading' ? <span className="spin big-spin" role="status" aria-label="Opening the file" /> : <Icon name="music" />}
            <b>Drop a song here</b>
            <span className="sm muted">MP3, M4A, WAV, FLAC or OGG. It stays on this computer.</span>
            <Button type="button" size="lg" disabled={busy !== null} onClick={() => input.current?.click()}><Icon name="upload" />Choose a file</Button>
          </div>
          <input ref={input} type="file" hidden accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
          <div className="or-link">
            <Label htmlFor="video">No file? Paste a YouTube link</Label>
            <Input id="video" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={link} onChange={(e) => paste(e.target.value)} />
            <p className="sm muted mt-2">It plays in YouTube’s player with the lyrics beside it. The music stays in.</p>
          </div>
        </>
      ) : (
        <>
          <div className="song-card">
            <Cover song={{ title, cover: picture, video: 'video' in source ? source.video : null }} />
            <div className="grid gap-4">
              <div><Label htmlFor="title">Song</Label><Input id="title" value={title} maxLength={200} autoFocus={!title} placeholder="Its name, or a link to its lyrics on lrclib.net" onChange={(e) => setTitle(e.target.value)} /></div>
              <div><Label htmlFor="artist">Artist</Label><Input id="artist" value={artist} maxLength={200} onChange={(e) => setArtist(e.target.value)} /></div>
              <p className="sm muted num">{file ? `${file.file.name}, ${clockTime(file.facts.seconds)}` : 'From YouTube'} <button type="button" className="link" onClick={again}>Choose another</button></p>
            </div>
          </div>
          <section><h2>Lyrics</h2><FindLyrics title={title} artist={artist} seconds={file?.facts.seconds ?? null} onChoose={choose} /></section>
          <div className="acts">
            {file && <Button type="button" variant="secondary" size="lg" disabled={!title.trim() || busy !== null} aria-busy={busy === 'keep' || undefined} onClick={() => void save('keep')}>Keep the music</Button>}
            <Button type="button" size="lg" disabled={!title.trim() || busy !== null} aria-busy={busy !== null || undefined} onClick={() => void save(file ? 'out' : 'keep')}>{busy && <span className="spin" />}{file ? 'Take the music out' : 'Add the song'}</Button>
          </div>
        </>
      )}
      {error && <p className="sm err mt-4" role="alert">{error}</p>}
    </main>
  );
}
