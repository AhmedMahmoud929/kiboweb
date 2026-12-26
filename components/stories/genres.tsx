import type { ReactNode } from 'react';
import type { Genre } from '@/lib/contract';

export const GENRE_NAMES: Record<Genre, string> = { mystery: 'Mystery', funny: 'Funny', thriller: 'Thriller', adventure: 'Adventure', drama: 'Drama', scifi: 'Science fiction', fantasy: 'Fantasy', everyday: 'Everyday life' };
const SIGNS: Record<Genre, ReactNode> = {
  mystery: <><path d="M12 14.5a4 4 0 0 0 2-7.5 4 4 0 0 0-4 0 4 4 0 0 0 2 7.500zM10 14l-2 6h8l-2-6" /></>,
  funny: <><circle cx="12" cy="12" r="8.5" /><path d="M8 13.500a4.2 4.2 0 0 0 8 0zM9 9.300v.01M15 9.300v.01" /></>,
  thriller: <><circle cx="12" cy="13" r="7.5" /><path d="M12 8.500V13l3 2M9.5 2.500h5" /></>,
  adventure: <path d="M2.5 19 9 7l4 7 2.5-4 6 9zM7.4 10l1.6 1.5 1.6-1.5" />,
  drama: <><path d="M4 5h9v5.500a4.5 4.5 0 0 1-9 0zM6.5 8v.01M10.5 8v.01M7 11.500a2 2 0 0 0 3 0" /><path d="M15.5 9H20v5.500a4.5 4.5 0 0 1-8.3 2.400M17.2 12v.01M14.5 16.500a2 2 0 0 1 2.6-.4" /></>,
  scifi: <><circle cx="12" cy="12" r="5" /><path d="M7.8 14.700C4.6 16.9 2.5 18.3 3 19c.8 1.2 6.3-1.5 10.7-4.600S22 7 21.2 5.800c-.5-.8-2.7-.1-5.3 1.3" /></>,
  fantasy: <path d="M12 3l2.2 6.300L20.5 12l-6.3 2.200L12 21l-2.2-6.800L3.5 12l6.3-2.700zM19 3v3M17.5 4.500h3" />,
  everyday: <path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2.25 2.25 0 0 1 0 4.500H16M8.5 6V4M12.5 6V4" />,
};
export const Sign = ({ genre }: { genre: Genre }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{SIGNS[genre]}</svg>;

/** The book of a story: a colour and a sign for its kind. */
export const Book = ({ genre, title, lang }: { genre: Genre; title?: string; lang?: string }) => (
  <span className={title ? 'book' : 'book mini'} data-genre={genre}>{title && <b lang={lang}>{title}</b>}<Sign genre={genre} /></span>
);
