import type { Metadata } from 'next';
import { NewText } from '@/components/structures/new-text';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'New text' };

export default async function Page({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  const { video = '' } = await searchParams;
  return <NewText link={/^[\w-]{11}$/.test(video) ? video : null} recent={app().store.episodes.recent()} />;
}
