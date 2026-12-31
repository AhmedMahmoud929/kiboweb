import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Record } from '@/components/library/record';
import { app } from '@/lib/app';
import { isAppError } from '@/lib/core/errors';

type Props = { params: Promise<{ id: string }> };
async function load(id: string) {
  try {
    return (await app()).library.record(id);
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id))?.episode.name ?? 'Episode' };
}

export default async function Page({ params }: Props) {
  const found = await load((await params).id);
  if (!found) notFound();
  return <Record key={found.episode.id} record={found} />;
}
