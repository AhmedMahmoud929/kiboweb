'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { api, messageOf } from '@/lib/client/api';
import { useKeys } from '@/lib/client/use-keys';
import { watchLink } from '@/lib/client/youtube';
import { MAX_TEXT, MIN_TEXT_WORDS, type Video } from '@/lib/contract';
import { cueText, readTimes, videoId, type Cue } from '@/lib/core/cues';
import { photoOf } from '@/lib/core/pictures';
import { cleanTranscript } from '@/lib/core/transcript';
import type { EpisodeLine } from '@/lib/episode-store';
import { LEARNING_INFO } from '@/lib/languages';
import { SAMPLES } from '@/lib/samples';
import { Key } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';

/** `failed` says why YouTube gave no captions; the learner can then paste the transcript, and the video stays. */
interface Source { id: string; title: string; cues: Cue[]; cut: boolean; failed: string | null }

/** One field for whatever they have: a link, a text, or a file. `first` is for someone without any text yet. */
export function NewText({ recent, first = false, link = null }: { /** A video to begin with. */ link?: string | null; recent: Pick<EpisodeLine, 'id' | 'name' | 'image'>[]; first?: boolean }) {
  const router = useRouter();
  const { learning } = useShell();
  const file = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const asked = useRef(0);
  const [getting, setGetting] = useState(false);
  const [video, setVideo] = useState<Source | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const { name } = LEARNING_INFO[learning];
  const clean = cleanTranscript(text);
  const words = clean ? clean.split(/\s+/).length : 0;
  const long = clean.length > MAX_TEXT;
  const ready = words >= MIN_TEXT_WORDS && !long && !busy && !getting;

  const drop = () => { asked.current++; setVideo(null); setGetting(false); setText(''); setError(''); field.current?.focus(); };
  const load = async (id: string, address: string) => {
    const mine = ++asked.current;
    setGetting(true);
    try {
      const got = await api<Omit<Source, 'failed'>>('POST', 'video', { url: address });
      if (mine !== asked.current) return;
      setVideo({ ...got, failed: null });
      setText(cueText(got.cues));
    } catch (e) {
      if (mine !== asked.current) return;
      setVideo({ id, title: '', cues: [], cut: false, failed: messageOf(e) });
      setText('');
    }
    setGetting(false);
  };
  /** A link alone in the field is a video; anything else is a text. */
  const put = (value: string) => {
    setText(value);
    setError('');
    const address = value.trim();
    const id = !video && !/\s/.test(address) ? videoId(address) : null;
    if (id) void load(id, address);
  };
  const given = useRef(link);
  useEffect(() => {
    if (!given.current) return;
    put(watchLink(given.current));
    given.current = null;
  });
  const find = async () => {
    if (!ready) return;
    setBusy(true);
    // A pasted transcript has its own times.
    const from: Video | undefined = video ? { id: video.id, title: video.title, cues: video.cues.length ? video.cues : readTimes(text) } : undefined;
    try {
      const { id } = await api<{ id: string }>('POST', 'texts', { text: clean, video: from });
      router.push(`/structures/${id}`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const take = async (episode: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>('POST', `library/${episode}`, { do: 'structures' });
      router.push(`/structures/${id}`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const open = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (!/\.(txt|srt|vtt|md)$/i.test(chosen.name) || chosen.size > 2_000_000) return setError('Choose a .txt, .srt or .vtt file.');
    const content = await chosen.text();
    put(cleanTranscript(content));
    if (video) setVideo({ ...video, cues: readTimes(content) });
  };
  const onDrop = (e: DragEvent) => {
    setOver(false);
    if (!e.dataTransfer.files[0]) return;
    e.preventDefault();
    void open(e.dataTransfer.files[0]);
  };
  useKeys({ 'Ctrl+Enter': find });
  const problem = error || (long ? 'Too long. Half an hour of talking is the most at once.' : '');

  return (
    <main className="wrap narrow new-text">
      {!first && <Link className={buttonVariants({ variant: 'ghost', className: 'mb-3 -ml-3.5' })} href="/structures"><Icon name="left" />Structures</Link>}
      <h1>What did you watch or read?</h1>
      <p className="muted mt-2">KiboWeb picks the sentences worth learning. You practise each one until you can say it.</p>
      {video && (
        <div className="clip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="thumb"><img src={photoOf(video.id)} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>
          <div><b lang={learning}>{video.title || 'Your video'}</b><span className="sm muted">{video.failed ? 'Paste its transcript below' : video.cut ? 'The first part. The video is too long to take all at once' : 'Captions from YouTube'}</span></div>
          <Button type="button" variant="ghost" size="icon" aria-label="Remove the video" onClick={drop}><Icon name="x" /></Button>
        </div>
      )}
      {video?.failed && (
        <div className="note failed" role="alert">
          <Icon name="alert" />
          <div>
            <p><b>{video.failed}</b></p>
            <p>You can still use it: <a href={watchLink(video.id)} target="_blank" rel="noreferrer">open the video</a>, choose Show transcript in its description, copy it and paste it here. Keep the times: they are what plays the right moment.</p>
          </div>
        </div>
      )}
      <div className={over ? 'sheet over-it' : 'sheet'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <Textarea id="text" ref={field} className="paste" lang={learning} dir="ltr" autoFocus spellCheck={false} aria-label={video ? 'The transcript' : `A YouTube link or ${name} text`} placeholder={video ? 'Paste the transcript here' : `Paste a YouTube link or ${name} text`}
          readOnly={getting} aria-invalid={long || undefined} aria-describedby="text-status" value={text} onChange={(e) => put(e.target.value)} />
        {getting && <p className="getting" role="status"><span className="spin" aria-hidden="true" />Getting the captions</p>}
      </div>
      <input ref={file} type="file" hidden accept=".txt,.srt,.vtt,.md" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="under">
        {text ? <Button type="button" variant="ghost" onClick={() => { setText(''); setError(''); if (video) setVideo({ ...video, cues: [] }); field.current?.focus(); }}><Icon name="x" />Clear</Button> : (
          <>
            <Button type="button" variant="ghost" onClick={() => file.current?.click()}><Icon name="file" />Open a file</Button>
            {!video && <Button type="button" variant="ghost" onClick={() => put(SAMPLES[learning])}><Icon name="reading" />Use a sample</Button>}
          </>
        )}
        <p id="text-status" className={problem ? 'sm err' : 'sm muted num'} role={problem ? 'alert' : 'status'}>{problem || (!words || getting ? '' : words < MIN_TEXT_WORDS ? 'Paste at least a few sentences.' : `${words.toLocaleString('en')} words`)}</p>
        <Button type="button" size="lg" disabled={!ready} aria-busy={busy} onClick={find}>Find structures<Key>Ctrl Enter</Key></Button>
      </div>
      {recent.length > 0 && !video && !text && (
        <section>
          <h2>Or take an episode you opened</h2>
          <ul className="texts">
            {recent.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => take(e.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <span className="thumb"><img src={e.image} alt="" onError={(ev) => { ev.currentTarget.style.visibility = 'hidden'; }} /></span>
                  <span><b lang={learning}>{e.name}</b></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
