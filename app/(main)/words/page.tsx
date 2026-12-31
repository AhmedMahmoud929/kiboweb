import type { Metadata } from 'next';
import { Fresh } from '@/components/common';
import { cookies } from 'next/headers';
import { BY } from '@/components/words/facts';
import { Words, type WordRow } from '@/components/words/words';
import { app } from '@/lib/app';
import { dayLabel } from '@/lib/client/format';
import { endOfDay } from '@/lib/days';

export const metadata: Metadata = { title: 'My words' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = await searchParams;
  // Progress links to the words of one kind.
  const filter = Object.fromEntries(BY.flatMap(({ by, all }) => (all.includes(String(asked[by])) ? [[by, String(asked[by])]] : [])));
  const view = (await cookies()).get('words-view')?.value === 'grid' ? 'grid' : 'list';
  const end = endOfDay(Date.now());
  const rows = (await app()).store.words().flatMap(({ id, data, due, reps, strength, paused, lapses, createdAt }): WordRow[] =>
    data ? [{ id, term: data.term, meaning: data.short.native, native: data.native, also: data.home?.short ?? null, photo: data.image?.url ?? null, isNew: reps === 0 && !paused, isDue: due <= end && !paused, strength, paused, lapses, createdAt, when: paused ? 'Paused' : reps === 0 ? 'New' : due <= end ? 'Due now' : dayLabel(due), facts: data.facts ?? null }] : []);
  return <><Fresh /><Words today={(await app()).store.counts().due} rows={rows} view={view} filter={filter} /></>;
}
