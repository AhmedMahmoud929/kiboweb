import type { Metadata } from 'next';
import { ProgressPage } from '@/components/progress/progress';
import { shelfOf } from '@/components/stories/shelf';
import { Fresh } from '@/components/common';
import { app } from '@/lib/app';
import { OWNED } from '@/lib/contract';

export const metadata: Metadata = { title: 'Progress' };
export default async function Page() { return <><Fresh /><ProgressPage progress={(await app()).store.progress()} learned={(await app()).store.learned()} owned={(await app()).store.structures.all().filter((s) => s.right >= OWNED).length} facts={(await app()).store.words().flatMap((w) => (w.data?.facts ? [w.data.facts] : []))} goals={(await app()).store.game.goals()} books={shelfOf((await app()).store.stories.list())} /></>; }
