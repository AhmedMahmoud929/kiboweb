import type { Metadata } from 'next';
import { YourEpisodes } from '@/components/library/yours';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Your episodes' };

export default function Page() {
  return <YourEpisodes episodes={app().library.yours()} />;
}
