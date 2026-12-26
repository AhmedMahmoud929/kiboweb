import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Welcome } from '@/components/settings/welcome';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Welcome' };

export default function Page() {
  const { store, installed, keys } = app();
  const step = store.setup();
  if (step === 'done') redirect('/');
  return <Welcome step={step} installed={installed()} keys={keys()} settings={store.settings()} />;
}
