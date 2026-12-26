import type { Metadata } from 'next';
import { AddWords } from '@/components/add/add-words';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Add words' };

export default function Page() {
  return (
    <main className="wrap">
      <div className="narrow">
        <h1>Add words</h1>
        <p className="lead muted">One word or short phrase per line. Each one gets a photo, a meaning, a situation and an example.</p>
        <AddWords saved={app().store.words().map((w) => ({ id: w.id, term: w.data?.term ?? w.input }))} />
      </div>
    </main>
  );
}
