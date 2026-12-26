'use client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { GENRES, MAX_LIKES, type Genre, type StoryTaste } from '@/lib/contract';
import { CHAPTERS } from '@/lib/core/taste';
import { Segmented } from '../common';
import { GENRE_NAMES, Sign } from './genres';

const SHAPES: { value: StoryTaste['shape']; label: string }[] = [{ value: 'mix', label: 'Mixed' }, { value: 'single', label: 'One day' }, { value: 'chapters', label: `${CHAPTERS} chapters` }];
const SHAPE_NOTE: Record<StoryTaste['shape'], string> = {
  mix: `A story in ${CHAPTERS} chapters, then one that ends the same day.`,
  single: 'Every day a whole story.',
  chapters: `${CHAPTERS} chapters, one a day. Each stops where you want to know more.`,
};
const LENGTHS: { value: StoryTaste['length']; label: string }[] = [{ value: 'short', label: 'Short' }, { value: 'medium', label: 'Medium' }, { value: 'long', label: 'Long' }];
const LENGTH_NOTE: Record<StoryTaste['length'], string> = { short: 'About 1 page of a small book.', medium: 'About 2 pages of a small book.', long: 'About 3 pages of a small book.' };

/** The kinds, the length and the shape of the stories. At least one kind stays chosen. */
export function TasteFields({ value, live, onChange }: { value: StoryTaste; /** Also while typing, not only when the field is left. */ live?: boolean; onChange: (taste: StoryTaste) => void }) {
  return (
    <div className="taste">
      <div>
        <h3 className="label">Kinds you enjoy</h3>
        <ToggleGroup type="multiple" className="kinds-of" aria-label="Kinds you enjoy" value={value.genres} onValueChange={(genres) => genres.length && onChange({ ...value, genres: genres as Genre[] })}>
          {GENRES.map((g) => <ToggleGroupItem key={g} value={g} className="kind"><Sign genre={g} />{GENRE_NAMES[g]}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      <div className="two-of">
        <div><h3 className="label">Story type</h3><Segmented label="Story type" value={value.shape} options={SHAPES} onChange={(shape) => onChange({ ...value, shape })} /><p className="sm muted mt-2">{SHAPE_NOTE[value.shape]}</p></div>
        <div><h3 className="label">Length</h3><Segmented label="Length" value={value.length} options={LENGTHS} onChange={(length) => onChange({ ...value, length })} /><p className="sm muted mt-2">{LENGTH_NOTE[value.length]}</p></div>
      </div>
      <div>
        <Label htmlFor="likes">Things you like <span className="muted font-normal">(optional)</span></Label>
        <Input id="likes" key={live ? 'live' : value.likes} maxLength={MAX_LIKES} dir="auto" autoComplete="off" placeholder="football, cooking, old films" {...(live ? { value: value.likes, onChange: (e) => onChange({ ...value, likes: e.target.value }) } : { defaultValue: value.likes, onBlur: (e) => e.target.value.trim() !== value.likes && onChange({ ...value, likes: e.target.value.trim() }) })} />
      </div>
    </div>
  );
}
