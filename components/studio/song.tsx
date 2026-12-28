'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Slider } from '@/components/ui/slider';
import { api, messageOf } from '@/lib/client/api';
import { flush } from '@/lib/client/clock';
import { readFile, sendFile } from '@/lib/client/songs';
import { useKeys } from '@/lib/client/use-keys';
import { hush } from '@/lib/client/voice';
import { watchLink } from '@/lib/client/youtube';
import type { Song } from '@/lib/contract';
import { shifted } from '@/lib/core/songs';
import { WATCHING_COOKIE, type Watching } from '@/lib/core/watching';
import { Key, Modal, Segmented } from '../common';
import { Icon } from '../icon';
import { Lines } from '../library/lines';
import { One } from '../library/one';
import { useHold } from '../library/use-hold';
import { usePlayer } from '../library/use-player';
import { clockTime } from '../library/words';
import { useShell } from '../shell';
import { Cover } from './cover';
import { ChooseCover, findCover } from './covers';
import { OtherLyrics } from './lyrics';

const SAVE_MS = 15_000;
const SLOW = 0.75;
const JUST = 1.5;
const JUMP = 10;
const SHIFT = 0.25;
/** The end of a song is not a place to go on from. */
const NEARLY = 0.95;

/** One song: its voice, or all of it, with the lyrics beside it. */
export function SongPage({ initial, terms, watching }: { initial: Song; terms: string[]; watching: Watching }) {
  const router = useRouter();
  const { toast } = useShell();
  const [song, setSong] = useState(initial);
  const [ways, setWays] = useState(watching);
  const [music, setMusic] = useState(!initial.voice);
  const [hidden, setHidden] = useState(false);
  const [asking, setAsking] = useState<'lyrics' | 'cover' | 'remove' | null>(null);
  const [shift, setShift] = useState(initial.shift);
  const [stars, setStars] = useState<ReadonlySet<number>>(new Set(initial.stars));
  const [drag, setDrag] = useState<number | null>(null);
  const again = useRef<HTMLInputElement>(null);
  const { id, title, artist, learning, seconds, video, sound, voice } = song;
  const path = `studio/${id}`;
  const here = video !== null || sound !== null;
  const [first] = useState(initial.at < seconds * NEARLY ? initial.at : 0);
  const player = usePlayer(video ?? id, first, ways.pace, () => void api('POST', path, { do: 'at', at: 0 }).catch(() => {}), { audio: video ? null : `/api/${path}/sound?of=${music || !voice ? 'sound' : 'voice'}` });
  const { box, state, playing, time, play, pause, seek, free } = player;
  const hold = useHold(player);
  const lines = useMemo(() => song.lines && shifted(song.lines, shift), [song.lines, shift]);
  const timed = lines?.some((l) => l.to > 0) ?? false;
  const now = useMemo(() => (timed && lines && state !== 'poster' ? lines.findLastIndex((l) => l.from <= time + 0.15) : -1), [timed, lines, time, state]);
  const one = ways.view === 'one' && lines !== null && here;

  const change = (some: Partial<Watching>) => {
    const next = { ...ways, ...some };
    setWays(next);
    document.cookie = `${WATCHING_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
  };
  // Opened now, so that it is the first in the Studio, and its place is kept while it plays.
  const place = useRef(first);
  useEffect(() => { place.current = time; }, [time]);
  const save = useCallback(() => void api('POST', path, { do: 'at', at: place.current }).catch(() => {}), [path]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(save, SAVE_MS);
    return () => { clearInterval(timer); save(); };
  }, [playing, save]);

  const star = (line: number) => {
    const next = new Set(stars);
    if (!next.delete(line)) next.add(line);
    setStars(next);
    api('POST', path, { do: 'stars', stars: [...next].sort((a, b) => a - b) }).catch((e: unknown) => toast(messageOf(e)));
  };
  const move = (by: number) => {
    const next = Math.round((shift + by) * 100) / 100;
    setShift(next);
    void api('POST', path, { do: 'shift', shift: next }).catch((e: unknown) => toast(messageOf(e)));
  };
  const { cover } = song;
  const setCover = (next: string) => setSong((was) => ({ ...was, cover: next }));
  useEffect(() => { if (!cover && !video) void findCover(id).then((next) => next && setCover(next)); }, [id, cover, video]);
  const leave = () => { pause(); hush(); flush(); router.push('/studio'); router.refresh(); };
  const step = (by: -1 | 0 | 1) => {
    if (state !== 'ready') return;
    if (!lines || !timed) return seek(Math.max(0, time + (by || -1) * JUMP));
    const back = by === -1 && time - (lines[now]?.from ?? 0) > JUST ? 0 : by;
    const line = lines[Math.max(0, Math.min(lines.length - 1, now + back))];
    if (line) seek(line.from);
  };
  const toggle = () => (playing ? pause() : play());
  const slow = ways.pace < 1;
  const changePace = () => change({ pace: slow ? 1 : SLOW });
  const show = (view: Watching['view']) => {
    free();
    change({ view });
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const structures = () => void api<{ id: string }>('POST', path, { do: 'structures' }).then(({ id: at }) => { pause(); router.push(`/structures/${at}`); }, (e: unknown) => toast(messageOf(e)));
  const lyrics = (text: string) => void api<Song>('POST', path, { do: 'lyrics', lyrics: text }).then((next) => { setSong(next); setShift(0); setStars(new Set()); setAsking(null); }, (e: unknown) => toast(messageOf(e)));
  const remove = () => void api('DELETE', path).then(() => { pause(); router.push('/studio'); router.refresh(); }, (e: unknown) => toast(messageOf(e)));
  const bring = async (file: File | undefined) => {
    if (!file) return;
    const facts = await readFile(file).catch(() => null);
    if (!facts) return toast(`“${file.name}” can’t be played here.`);
    try {
      await sendFile(id, 'sound', file, facts.type);
      await api('POST', path, { do: 'long', seconds: facts.seconds });
      location.reload();
    } catch (e) { toast(messageOf(e)); }
  };

  const common = { KeyH: () => setHidden(!hidden), KeyV: lines && here && (() => show(one ? 'text' : 'one')) };
  useKeys(asking ? {} : one ? common : { ...common, Escape: leave, ...(here && { Space: toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1), KeyR: () => step(0), KeyS: changePace }) });

  const at = drag ?? time;
  return (
    <div className="nofoot episode song">
      <header className="top">
        <Button type="button" variant="ghost" aria-label="Close" onClick={leave}><Icon name="x" /><span className="t">Close</span><Key>Esc</Key></Button>
        {lines && here ? <Segmented label="What to show" className="views" value={one ? 'one' : 'text'} options={[{ value: 'text', label: 'Full lyrics' }, { value: 'one', label: 'One by one' }]} onChange={show} /> : <span />}
        {lines ? <Button type="button" variant="ghost" aria-pressed={hidden} aria-label={hidden ? 'Show the lyrics' : 'Hide the lyrics'} onClick={() => setHidden(!hidden)}><Icon name={hidden ? 'show' : 'hide'} /><span className="t">{hidden ? 'Show the lyrics' : 'Hide the lyrics'}</span><Key>H</Key></Button> : <span />}
      </header>
      <main className={one ? 'one' : hidden && lines ? 'alone-in' : undefined}>
        <div className="film">
          {!here ? (
            <div className="screen sound over">
              <h2>The sound of this song isn’t here</h2>
              <p className="sm muted">A copy of your data doesn’t have the files of the Studio. Choose the file again, and all goes on.</p>
              <div className="acts"><Button type="button" size="lg" onClick={() => again.current?.click()}><Icon name="upload" />Choose the file</Button></div>
              <input ref={again} type="file" hidden accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          ) : video ? (
            <div className="screen">
              <div ref={box} hidden={state === 'failed'} />
              {state === 'poster' && <button type="button" className="poster" onClick={play} aria-label="Play the song"><Cover song={song} /><span className="go"><Icon name="play" /></span></button>}
              {state === 'failed' && <div className="no-film"><p>This video can’t be played here. YouTube can’t be reached, or its owner doesn’t allow it.</p><a className={buttonVariants({ variant: 'secondary' })} href={watchLink(video, time)} target="_blank" rel="noreferrer"><Icon name="play" />Open it on YouTube</a></div>}
            </div>
          ) : (
            <div className="screen sound">
              <button type="button" className="poster" onClick={toggle} disabled={state === 'loading' || state === 'failed'} aria-label={playing ? 'Pause' : 'Play the song'}>
                <Cover song={song} /><span className="go">{state === 'loading' ? <span className="spin" /> : <Icon name={playing ? 'pause' : 'play'} />}</span>
              </button>
              <div className="where">
                {state === 'failed' ? <p role="status">This song can’t be played now. Open it again.</p> : (
                  <>
                    <Slider aria-label={`Place in ${title}`} aria-valuetext={`${clockTime(at)} of ${clockTime(seconds)}`} value={[Math.min(at, seconds)]} max={seconds} step={1} disabled={state === 'loading'} onValueChange={([to]) => setDrag(to ?? 0)} onValueCommit={([to]) => { setDrag(null); seek(to ?? 0); }} />
                    <p className="sm muted num"><span>{clockTime(at)}</span><span>{clockTime(seconds)}</span></p>
                  </>
                )}
                {voice ? <Segmented label="What to hear" className="hear" value={music ? 'all' : 'voice'} options={[{ value: 'voice', label: 'Voice only' }, { value: 'all', label: 'With music' }]} onChange={(v) => { free(); setMusic(v === 'all'); }} />
                  : <a className={buttonVariants({ variant: 'secondary', className: 'hear' })} href={`/studio/${id}/voice`}><Icon name="mic" />Take the music out</a>}
              </div>
            </div>
          )}
          {one && lines ? <One id={id} path={path} learning={learning} lines={lines} terms={terms} player={player} ways={ways} onWays={change} hidden={hidden} stars={stars} onStar={star} onHold={hold} onLeave={leave} /> : here && (
            <div className="keys">
              <Button type="button" variant="secondary" disabled={state === 'loading' || state === 'failed'} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : 'Play'}<Key>Space</Key></Button>
              <Button type="button" variant="ghost" disabled={state !== 'ready'} aria-label={timed ? 'Line back' : `${JUMP} seconds back`} onClick={() => step(-1)}><Icon name="left" /><span className="t">{timed ? 'Line back' : `${JUMP} seconds back`}</span><Key>←</Key></Button>
              <Button type="button" variant="ghost" disabled={state !== 'ready'} aria-pressed={slow} onClick={changePace}>{slow ? 'Normal speed' : 'Slower'}<Key>S</Key></Button>
            </div>
          )}
          <h1 lang={learning}>{title}</h1>
          {artist && <p className="sm muted mt-1">{artist}</p>}
          {/* A press leaves the focus alone, so that Space still plays and pauses. */}
          {timed && here && (
            <div className="shift" onMouseDown={(e) => e.preventDefault()}><span className="sm muted num">Lyrics {shift === 0 ? 'as written' : `${Math.abs(shift)} s ${shift < 0 ? 'earlier' : 'later'}`}</span><Button type="button" variant="ghost" onClick={() => move(-SHIFT)}>Earlier</Button><Button type="button" variant="ghost" onClick={() => move(SHIFT)}>Later</Button></div>
          )}
          {lines && !timed && <p className="mt-3 sm muted">These lyrics come without times, so they don’t follow the song.</p>}
          <div className="acts">
            {lines && <Button type="button" variant="secondary" size="lg" onClick={structures}><Icon name="blocks" />{song.textId ? 'Its structures' : 'Find its structures'}</Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="lg"><Icon name="more" />More</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {lines && <DropdownMenuItem onSelect={() => { pause(); setAsking('lyrics'); }}><Icon name="edit" />Change the lyrics</DropdownMenuItem>}
                {!video && <DropdownMenuItem onSelect={() => { pause(); setAsking('cover'); }}><Icon name="photo" />Change the cover</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => { pause(); setAsking('remove'); }}><Icon name="trash" />Remove this song</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {!one && !(hidden && lines) && (
          <section className="said-in" aria-label="Lyrics">
            {lines ? <Lines lines={lines} learning={learning} terms={terms} now={now} onPlay={timed && here && state !== 'failed' ? seek : null} onWord={hold} />
              : <div className="bring"><h2>Lyrics</h2><OtherLyrics title={title} artist={artist} seconds={seconds || null} onUse={lyrics} /></div>}
          </section>
        )}
      </main>
      {asking === 'lyrics' && <Modal wide title="Change the lyrics" onClose={() => setAsking(null)}><p className="sm muted mb-4">Starred lines belong to the old lyrics, so they go with them.</p><OtherLyrics title={title} artist={artist} seconds={seconds || null} onUse={lyrics} onCancel={() => setAsking(null)} /></Modal>}
      {asking === 'cover' && <Modal wide title="Change the cover" onClose={() => setAsking(null)}><ChooseCover song={song} onDone={(next) => { setCover(next); setAsking(null); }} /></Modal>}
      {asking === 'remove' && (
        <Modal alert title="Remove this song?" onClose={() => setAsking(null)}>
          <p className="muted mt-2">{title} and its sound are deleted from KiboWeb. Words and structures you took from it stay. Your own file is not touched.</p>
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={() => setAsking(null)}>Keep it</Button><Button type="button" variant="destructive" onClick={remove}>Remove</Button></div>
        </Modal>
      )}
    </div>
  );
}
