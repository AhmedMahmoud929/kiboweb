import type { Metadata } from 'next';
import { Fresh } from '@/components/common';
import { TalkHomePage } from '@/components/talk/home';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Speak and write' };

export default function Page() {
  const { store, talks } = app();
  // New scenes are on their way before they are missed.
  talks.fill();
  const { provider } = store.settings().jobs.write;
  return <><Fresh /><TalkHomePage initial={talks.state(provider)} provider={provider} /></>;
}
