'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Icon } from '../icon';

interface Name { title: string; artist: string }

/** The name of a song and its artist. A video's title often has the two the other way round. */
export function NameForm({ title, artist, onUse, onCancel }: Name & { onUse: (name: Name) => void; onCancel: () => void }) {
  const [name, setName] = useState<Name>({ title, artist });
  const save = (e: FormEvent) => { e.preventDefault(); if (name.title.trim()) onUse({ title: name.title.trim(), artist: name.artist.trim() }); };
  return (
    <form className="grid gap-4 mt-4" onSubmit={save}>
      <div><Label htmlFor="song-name">Song</Label><Input id="song-name" value={name.title} maxLength={200} onChange={(e) => setName({ ...name, title: e.target.value })} /></div>
      <div><Label htmlFor="song-artist">Artist</Label><Input id="song-artist" value={name.artist} maxLength={200} onChange={(e) => setName({ ...name, artist: e.target.value })} /></div>
      <Button type="button" variant="ghost" className="justify-self-start -ml-3.5" onClick={() => setName({ title: name.artist, artist: name.title })}><Icon name="repeat" />Swap the two</Button>
      <div className="acts"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={!name.title.trim()}>Save</Button></div>
    </form>
  );
}
