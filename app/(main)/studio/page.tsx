import type { Metadata } from 'next';
import { NewSong } from '@/components/studio/new-song';
import { Songs } from '@/components/studio/songs';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Studio' };

export default async function Page() {
  const songs = (await app()).store.songs.list();
  return songs.length ? <Songs songs={songs} /> : <NewSong first />;
}
