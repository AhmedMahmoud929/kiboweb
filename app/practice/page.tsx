import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Practice } from '@/components/structures/practice';
import { app } from '@/lib/app';
import { OWNED } from '@/lib/contract';
import { nextUp } from '@/lib/core/practice';
import { needSetup } from '@/lib/setup';
import { momentsOf, videoIn } from '@/lib/structures';

export const metadata: Metadata = { title: 'Practise a structure' };

/** One structure: the one asked for, or the next of a text or of all. `after` names the ones just practised, which can wait. */
export default async function Page({ searchParams }: { searchParams: Promise<{ text?: string; one?: string; after?: string }> }) {
  await needSetup();
  const { text, one, after = '' } = await searchParams;
  const { store } = await app();
  const rows = (text ? store.structures.of(text) : store.structures.all()).filter((s) => s.lesson);
  const seen = after.split(',').filter(Boolean);
  const chosen = one ? rows.find((s) => s.id === one) : nextUp(rows, seen)[0];
  const back = one && chosen ? `/structures/${chosen.textId}` : text ? `/structures/${text}` : '/structures';
  if (!chosen?.lesson) redirect(back);
  const video = store.structures.texts().find((t) => t.id === chosen.textId)?.video ?? null;
  const others = one ? [] : nextUp(rows, seen).filter((s) => s.id !== chosen.id);
  const next = others.length ? `/practice?${text ? `text=${text}&` : ''}after=${[...seen, chosen.id].join()}` : null;
  // Where its text stands, without this one.
  const inText = store.structures.of(chosen.textId);
  const from = { title: store.structures.texts().find((t) => t.id === chosen.textId)?.title ?? '', owned: inText.filter((s) => s.right >= OWNED && s.id !== chosen.id).length, total: inText.length };
  // The next one starts afresh, also when it is reached from the end of this one.
  return (
    <Practice key={chosen.id} item={{ id: chosen.id, lesson: chosen.lesson, right: chosen.right, video: videoIn(video), moment: momentsOf(video, [chosen])[chosen.id] ?? null }}
      from={from} next={next} back={back} provider={store.settings().jobs.check.provider} />
  );
}
