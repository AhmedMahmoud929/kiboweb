import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Fresh } from '@/components/common';
import { factName } from '@/components/words/facts';
import { WordPage } from '@/components/words/word';
import { app } from '@/lib/app';
import { dayLabel } from '@/lib/client/format';
import { frameText } from '@/lib/core/frame';
import { headword } from '@/lib/core/term';
import type { CardRow } from '@/lib/contract';
import { RATING_NAMES } from '@/lib/contract';

type Props = { params: Promise<{ id: string }> };
async function load(id: string): Promise<CardRow | null> {
  try {
    const card = (await app()).store.get(id);
    return card.status === 'active' ? card : null;
  } catch {
    return null;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = (await load((await params).id))?.data;
  return { title: data ? headword(frameText(data.term), data.facts?.type ?? data.pos, data.learning) : 'Word' };
}

export default async function Page({ params }: Props) {
  const card = await load((await params).id);
  if (!card?.data) notFound();
  const last = (await app()).store.lastReview(card.id);
  const facts: [string, string][] = [
    ['Next review', card.paused ? 'Paused' : card.due <= Date.now() ? ((await app()).store.queue().some((q) => q.id === card.id) ? 'Today' : 'Another day (daily limit)') : dayLabel(card.due)],
    ['Last review', last ? `${dayLabel(last.at)}, ${RATING_NAMES[last.rating]}` : 'Not yet'],
    ['Reviewed', card.reps === 1 ? 'Once' : `${card.reps} times`],
    ['Added', dayLabel(card.createdAt)],
  ];
  const known = card.data.facts;
  const about: [string, string][] = known ? [
    ['Use', factName(known.common)],
    ...(known.register === 'neutral' ? [] : [['Style', factName(known.register)] as [string, string]]),
    ...(known.family.length ? [['Family', known.family.join(', ')] as [string, string]] : []),
  ] : [];
  const said = (await app()).store.said(card.id).map((s) => ({ ...s, when: dayLabel(s.at) }));
  return <><Fresh /><WordPage id={card.id} data={card.data} reps={card.reps} paused={card.paused} strength={card.strength} facts={facts} about={about} said={said} /></>;
}
