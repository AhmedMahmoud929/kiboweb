import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { EpisodePage } from '@/components/library/episode';
import { app } from '@/lib/app';
import { isAppError } from '@/lib/core/errors';
import { readWatching, WATCHING_COOKIE } from '@/lib/core/watching';
import { needSetup } from '@/lib/setup';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ask?: string }> };
async function load(id: string) {
  const { store, library } = await app();
  try {
    return library.episode(id, store.settings().jobs.write.provider);
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id))?.episode.name ?? 'Episode' };
}

export default async function Page({ params, searchParams }: Props) {
  await needSetup();
  const found = await load((await params).id);
  if (!found) notFound();
  const watching = readWatching((await cookies()).get(WATCHING_COOKIE)?.value);
  return <EpisodePage key={found.episode.id} initial={found} watching={watching} ask={(await searchParams).ask !== undefined} provider={(await app()).store.settings().jobs.check.provider} />;
}
