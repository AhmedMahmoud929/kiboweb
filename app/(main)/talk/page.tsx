import type { Metadata } from 'next';
import { Fresh } from '@/components/common';
import { TalkHomePage } from '@/components/talk/home';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Speak and write' };

export default async function Page() {
  const { store, talks } = await app();
  // New scenes are on their way before they are missed.
  talks.fill();
  const { provider } = store.settings().jobs.write;
  return <><Fresh /><TalkHomePage initial={talks.state(provider)} provider={provider} /></>;
}
