import type { Metadata } from 'next';
import { NewSong } from '@/components/studio/new-song';

export const metadata: Metadata = { title: 'Add a song' };

export default function Page() {
  return <NewSong />;
}
