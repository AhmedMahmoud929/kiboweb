import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Reader } from '@/components/stories/reader';
import { app } from '@/lib/app';
import { isAppError } from '@/lib/core/errors';
import { needSetup } from '@/lib/setup';

type Props = { params: Promise<{ id: string }> };
async function load(id: string) {
  const { stories } = (await app()).store;
  try {
    const chapter = stories.chapter(id);
    return { chapter, story: stories.get(chapter.storyId) };
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id))?.story.title ?? 'Story' };
}

export default async function Page({ params }: Props) {
  await needSetup();
  const found = await load((await params).id);
  if (!found) notFound();
  const { chapter, story } = found;
  return <Reader key={chapter.id} chapter={chapter} story={{ ...story, chapters: story.chapters.map(({ id, number, readAt }) => ({ id, number, read: readAt !== null })) }} provider={(await app()).store.settings().jobs.check.provider} />;
}
