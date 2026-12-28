'use client';

import type { SongCard } from '@/lib/contract';
import { photoOf } from '@/lib/core/pictures';
import { Icon } from '../icon';

const TONES = 5;
export const toneOf = (title: string) => [...title].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0) % TONES;
export const imageOf = ({ cover, video }: Pick<SongCard, 'cover' | 'video'>) => cover ?? (video && photoOf(video));
/** The picture of a song: from its file, of its video, or a calm color with a note. */
export function Cover({ song }: { song: Pick<SongCard, 'title' | 'cover' | 'video'> }) {
  const image = imageOf(song);
  return (
    <span className={`cover tone-${toneOf(song.title)}`}>
      <Icon name="music" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" decoding="async" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
    </span>
  );
}
