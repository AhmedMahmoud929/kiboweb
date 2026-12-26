import type { Metadata } from 'next';
import Link from 'next/link';
import { Library } from '@/components/library/library';
import { app } from '@/lib/app';
import { LEARNING_INFO } from '@/lib/languages';

export const metadata: Metadata = { title: 'Library' };

export default function Page() {
  const { store, library } = app();
  const { learning } = store.settings();
  if (learning !== 'en')
    return <main className="wrap"><h1>Library</h1><div className="empty"><h2>The library is in English</h2><p className="muted">BBC 6 Minute English and TED-Ed teach nothing in {LEARNING_INFO[learning].name}. For now, bring a video in {LEARNING_INFO[learning].name} yourself.</p><Link className="btn pri" href="/structures/new">Add a video</Link></div></main>;
  library.open();
  return <Library initial={library.state()} first={library.find({ source: null, topic: null, show: 'all', q: '', from: 0 })} />;
}
