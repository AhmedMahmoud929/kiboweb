import type { Genre } from '@/lib/contract';

export const GENRE_NAMES: Record<Genre, string> = { mystery: 'Mystery', funny: 'Funny', thriller: 'Thriller', adventure: 'Adventure', drama: 'Drama', scifi: 'Science fiction', fantasy: 'Fantasy', everyday: 'Everyday life' };
/** The scene of a kind of story. Its sky starts in the colour of the book, so that a cover goes on above it. */
export const Scenery = ({ genre }: { genre: Genre }) => <img src={`/stories/${genre}.svg`} alt="" width={320} height={220} draggable={false} />;

/** The book of a story: the colour and the scene of its kind. */
export const Book = ({ genre, title, lang }: { genre: Genre; title?: string; lang?: string }) => (
  <span className={title ? 'book' : 'book mini'} data-genre={genre}>{title && <b lang={lang}>{title}</b>}<Scenery genre={genre} /></span>
);
