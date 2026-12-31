import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Fixes } from '@/components/talk/fixes';
import { app } from '@/lib/app';
import { needSetup } from '@/lib/setup';

export const metadata: Metadata = { title: 'Say it right' };

export default async function Page() {
  await needSetup();
  const slips = (await app()).store.talks.slips();
  if (!slips.length) redirect('/talk');
  return <Fixes slips={slips} />;
}
