import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TextPage } from '@/components/structures/text-page';
import { app } from '@/lib/app';
import { isAppError } from '@/lib/core/errors';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> };
async function load(id: string) {
  const { store, structures } = await app();
  try {
    return structures.state(id, store.settings().jobs.write.provider);
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id))?.text.title ?? 'Text' };
}

export default async function Page({ params, searchParams }: Props) {
  const state = await load((await params).id);
  if (!state) notFound();
  return <TextPage initial={state} level={(await app()).store.levelIn(state.text.learning)} show={(await searchParams).show ?? null} />;
}
