import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { StorySetup } from '@/components/stories/setup';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Set up stories' };

export default async function Page() {
  const { stories } = (await app()).store;
  if (!stories.isOpen()) redirect('/');
  if (stories.chosen()) redirect('/settings#stories');
  return <StorySetup initial={stories.taste()} />;
}
