import type { Metadata } from 'next';
import { Today } from '@/components/today/today';
import { Fresh } from '@/components/common';
import { app } from '@/lib/app';
import { nextStep } from '@/lib/next-step';

export const metadata: Metadata = { title: { absolute: 'Today · KiboWeb' } };

export default function Page() {
  const { store } = app();
  const card = store.queue().find((q) => q.data.image)?.data ?? store.lastReviewed()?.data;
  return <><Fresh /><Today counts={store.counts()} progress={store.progress()} goals={store.game.goals()} next={nextStep(store, app().stories, { story: false })} story={app().stories.today(store.settings().jobs.write.provider)} photo={card?.image ? { image: card.image, term: card.term } : null} /></>;
}
