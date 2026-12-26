import type { Metadata } from 'next';
import { ProgressPage } from '@/components/progress/progress';
import { shelfOf } from '@/components/stories/shelf';
import { Fresh } from '@/components/common';
import { app } from '@/lib/app';
import { OWNED } from '@/lib/contract';

export const metadata: Metadata = { title: 'Progress' };
export default function Page() { return <><Fresh /><ProgressPage progress={app().store.progress()} learned={app().store.learned()} owned={app().store.structures.all().filter((s) => s.right >= OWNED).length} facts={app().store.words().flatMap((w) => (w.data?.facts ? [w.data.facts] : []))} goals={app().store.game.goals()} books={shelfOf(app().store.stories.list())} /></>; }
