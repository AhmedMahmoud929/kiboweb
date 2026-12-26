import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Talk } from '@/components/talk/talk';
import { app } from '@/lib/app';
import { isAppError } from '@/lib/core/errors';
import { needSetup } from '@/lib/setup';

type Props = { params: Promise<{ id: string }> };
function load(id: string) {
  try {
    return app().store.talks.get(id);
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: load((await params).id)?.scene.title ?? 'Speak and write' };
}

export default async function Page({ params }: Props) {
  needSetup();
  const talk = load((await params).id);
  if (!talk) notFound();
  return <Talk key={talk.id} talk={talk} provider={app().store.settings().jobs.check.provider} />;
}
