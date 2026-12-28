'use client';

import type { SongCard } from '@/lib/contract';
import { photoOf } from '@/lib/core/pictures';
import { Icon } from '../icon';

const TONES = 5;
/** The picture of a song: from its file, of its video, or a calm color with a note. */
export function Cover({ song: { title, cover, video } }: { song: Pick<SongCard, 'title' | 'cover' | 'video'> }) {
  const image = cover ?? (video && photoOf(video));
  const tone = [...title].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0) % TONES;
  return (
    <span className={`cover tone-${tone}`}>
      <Icon name="music" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" decoding="async" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
    </span>
  );
}
