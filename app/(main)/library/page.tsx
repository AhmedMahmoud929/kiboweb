import type { Metadata } from 'next';
import { Library } from '@/components/library/library';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Library' };

export default async function Page() {
  const { store, library } = await app();
  library.open();
  // Another language has other episodes, and begins afresh.
  return <Library key={store.settings().learning} initial={library.state()} first={library.find({ source: null, topic: null, series: null, show: 'all', q: '', from: 0 })} />;
}
