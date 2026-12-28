'use client';
import { useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { GENRES, type Genre } from '@/lib/contract';
import { Icon } from '../icon';
import { GENRE_ICONS, GENRE_NAMES } from './genres';
import { Shelf, type ShelfBook } from './shelf';

/** The shelf, with the kinds that are on it as filters. */
export function ShelfKinds({ books }: { books: ShelfBook[] }) {
  const [picked, setPicked] = useState<Genre | null>(null);
  const kinds = GENRES.map((genre) => ({ genre, n: books.filter((b) => b.genre === genre).length })).filter((k) => k.n > 0);
  // The last story of a kind can go while it is picked.
  const kind = kinds.some((k) => k.genre === picked) ? picked : null;
  return (
    <>
      {kinds.length > 1 && (
        <ToggleGroup type="single" className="badge-set shelf-kinds" aria-label="Kind of story" value={kind ?? ''} onValueChange={(v) => setPicked((v || null) as Genre | null)}>
          {kinds.map(({ genre, n }) => <ToggleGroupItem key={genre} value={genre} className="of-genre" data-genre={genre}><Icon name={GENRE_ICONS[genre]} />{GENRE_NAMES[genre]}<span className="n num">{n}</span></ToggleGroupItem>)}
        </ToggleGroup>
      )}
      <Shelf books={kind ? books.filter((b) => b.genre === kind) : books} />
    </>
  );
}
