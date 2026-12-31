import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Review } from '@/components/review/review';
import { app } from '@/lib/app';
import { needSetup } from '@/lib/setup';

export const metadata: Metadata = { title: 'Review' };

export default async function Page({ searchParams }: { searchParams: Promise<{ one?: string }> }) {
  await needSetup();
  const { store } = await app();
  const { one } = await searchParams;
  // One word, to say it for its own sake.
  const queue = one ? store.queueOf(one) : store.queue();
  if (!queue.length) redirect('/');
  return <Review key={one} only={Boolean(one)} queue={queue} provider={store.settings().jobs.check.provider} />;
}
