import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Fresh } from '@/components/common';
import { shelfOf } from '@/components/stories/shelf';
import { ShelfKinds } from '@/components/stories/shelf-kinds';
import { TodayStory } from '@/components/stories/today-story';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Stories' };

export default async function Page() {
  const { store, stories } = await app();
  const today = stories.today(store.settings().jobs.write.provider);
  if (today.state === 'off') redirect('/');
  if (today.state === 'found') redirect('/stories/setup');
  const books = shelfOf(store.stories.list());
  return (
    <main className="wrap">
      <Fresh />
      <h1>Stories</h1>
      <TodayStory initial={today} choose />
      <h2 className="mt-10 mb-5">Your shelf</h2>
      {books.length ? <ShelfKinds books={books} /> : <p className="muted">Stories you read are kept here, to read again.</p>}
    </main>
  );
}
