import type { Metadata } from 'next';
import { NewText } from '@/components/structures/new-text';
import { app } from '@/lib/app';
import { sourcesOf } from '@/lib/core/sources';

export const metadata: Metadata = { title: 'New text' };

export default async function Page({ searchParams }: { searchParams: Promise<{ video?: string }> }) {
  const { video = '' } = await searchParams;
  const { episodes, settings } = (await app()).store;
  return <NewText link={/^[\w-]{11}$/.test(video) ? video : null} recent={episodes.recent(sourcesOf(settings().learning))} />;
}
