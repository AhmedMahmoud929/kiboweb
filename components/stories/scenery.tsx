'use client';
import { useState } from 'react';
import type { Genre } from '@/lib/contract';

// The page can be ready after the picture has already failed: the ref sees that.
/** The cover of a story. Without one, or when it doesn't load, the scene of its kind, whose sky starts in the colour of the book. */
export function Scenery({ genre, cover }: { genre: Genre; cover?: string | null | undefined }) {
  const [lost, setLost] = useState<string | null>(null);
  if (cover && cover !== lost) return <img className="cover" src={cover} alt="" width={300} height={400} draggable={false} onError={() => setLost(cover)} ref={(img) => { if (img?.complete && !img.naturalWidth) setLost(cover); }} />;
  return <img src={`/stories/${genre}.svg`} alt="" width={320} height={220} draggable={false} />;
}
