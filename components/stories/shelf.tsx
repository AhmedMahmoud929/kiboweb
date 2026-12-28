import Link from 'next/link';
import { count } from '@/lib/client/format';
import type { Genre, StoryRow } from '@/lib/contract';
import { Book, GenreBadge } from './genres';

export interface ShelfBook { id: string; title: string; genre: Genre; cover: string | null; lang: string; chapter: string; read: number; total: number }

/** Stories with at least one chapter read, newest first. Each opens at its first chapter, or where reading stopped. */
export const shelfOf = (stories: StoryRow[]): ShelfBook[] => stories.flatMap((s) => {
  const read = s.chapters.filter((c) => c.readAt !== null);
  const at = read.length < s.total ? read.at(-1) : read[0];
  return at ? [{ id: s.id, title: s.title, genre: s.genre, cover: s.cover, lang: s.learning, chapter: at.id, read: read.length, total: s.total }] : [];
});

export const Shelf = ({ books }: { books: ShelfBook[] }) => (
  <ul className="shelf">
    {books.map((b) => (
      <li key={b.id}>
        <Link href={`/story/${b.chapter}`} prefetch={false}><Book genre={b.genre} cover={b.cover} title={b.title} lang={b.lang} />
          <span className="tags"><GenreBadge genre={b.genre} /><span className="sm muted num">{b.read < b.total ? `${b.read} of ${b.total} chapters read` : b.total > 1 ? count(b.total, 'chapter') : 'Read'}</span></span>
        </Link>
      </li>
    ))}
  </ul>
);
