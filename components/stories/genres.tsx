import { Badge } from '@/components/ui/badge';
import type { Genre } from '@/lib/contract';
import { Icon, type IconName } from '../icon';
import { Scenery } from './scenery';

export const GENRE_NAMES: Record<Genre, string> = { mystery: 'Mystery', funny: 'Funny', thriller: 'Thriller', adventure: 'Adventure', drama: 'Drama', scifi: 'Science fiction', fantasy: 'Fantasy', everyday: 'Everyday life' };
export const GENRE_ICONS: Record<Genre, IconName> = { mystery: 'search', funny: 'smile', thriller: 'clock', adventure: 'flag', drama: 'people', scifi: 'science', fantasy: 'spark', everyday: 'coffee' };
export const GenreBadge = ({ genre }: { genre: Genre }) => <Badge className="of-genre" data-genre={genre}><Icon name={GENRE_ICONS[genre]} />{GENRE_NAMES[genre]}</Badge>;
export { Scenery };

/** The book of a story: its own cover, or the colour and the scene of its kind. */
export const Book = ({ genre, title, lang, cover }: { genre: Genre; title?: string; lang?: string; cover?: string | null }) => (
  <span className={`book${title ? '' : ' mini'}`} data-genre={genre}>{title && <b lang={lang}>{title}</b>}<Scenery genre={genre} cover={cover} /></span>
);
