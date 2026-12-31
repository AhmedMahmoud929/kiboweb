import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { SongPage } from '@/components/studio/song';
import { app } from '@/lib/app';
import { cueText } from '@/lib/core/cues';
import { metIn } from '@/lib/core/episodes';
import { readWatching, WATCHING_COOKIE } from '@/lib/core/watching';
import { needSetup, songAt } from '@/lib/setup';

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await songAt((await params).id))?.title ?? 'Song' };
}

export default async function Page({ params }: Props) {
  await needSetup();
  const song = await songAt((await params).id);
  if (!song) notFound();
  const mine = song.lines ? metIn(cueText(song.lines), (await app()).store.stories.candidates(), song.learning) : [];
  return <SongPage key={song.id} initial={song} terms={mine.map((w) => w.term)} watching={readWatching((await cookies()).get(WATCHING_COOKIE)?.value)} />;
}
