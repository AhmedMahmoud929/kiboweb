import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { count } from '@/lib/client/format';
import type { SongCard } from '@/lib/contract';
import { Fresh } from '../common';
import { Icon } from '../icon';
import { clockTime } from '../library/words';
import { Cover } from './cover';
import { MissingCovers } from './covers';

export const Songs = ({ songs }: { songs: SongCard[] }) => (
  <main className="wrap studio">
    <Fresh />
    <MissingCovers ids={songs.filter((s) => !s.cover && !s.video && s.artist).map((s) => s.id)} />
    <div className="head">
      <div><h1>Studio</h1><p className="sm muted mt-1 num">{count(songs.length, 'song')} to sing along with, line by line</p></div>
      <Link className={buttonVariants()} href="/studio/new"><Icon name="plus" />Add a song</Link>
    </div>
    <ul className="songs">
      {songs.map((song) => (
        <li key={song.id}>
          <Link className="ep" href={`/song/${song.id}`} prefetch={false}>
            <Cover song={song} />
            <b lang={song.learning}>{song.title}</b>
            {song.artist && <span className="sm muted">{song.artist}</span>}
            <span className="tags">{song.voice ? <Badge className="voice-only"><Icon name="mic" />Voice only</Badge> : <Badge>With music</Badge>}{song.seconds > 0 && <span className="sm muted num">{clockTime(song.seconds)}</span>}</span>
          </Link>
        </li>
      ))}
    </ul>
  </main>
);
