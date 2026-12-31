import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { TakeOut } from '@/components/studio/take-out';
import { songAt } from '@/lib/setup';

export const metadata: Metadata = { title: 'Taking the music out' };

/** Its own page, always loaded afresh: only then may it use all cores (see next.config.ts). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const song = await songAt((await params).id);
  if (!song) notFound();
  if (!song.sound) redirect(`/song/${song.id}`);
  return <TakeOut song={song} />;
}
