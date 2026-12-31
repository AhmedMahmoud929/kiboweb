import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { AddWords } from '@/components/add/add-words';
import { Icon, type IconName } from '@/components/icon';
import { app } from '@/lib/app';

export const metadata: Metadata = { title: 'Add words' };

const GETS: [IconName, string][] = [['photo', 'A photo'], ['translate', 'Its meaning'], ['speaking', 'Three questions'], ['file', 'An example']];

export default async function Page() {
  return (
    <main className="wrap">
      <div className="narrow">
        <h1>Add words</h1>
        <p className="lead muted">One word or short phrase per line. Each one becomes a card with:</p>
        <p className="tags large mt-3">{GETS.map(([icon, name]) => <Badge key={name}><Icon name={icon} />{name}</Badge>)}</p>
        <AddWords saved={(await app()).store.words().map((w) => ({ id: w.id, term: w.data?.term ?? w.input }))} />
      </div>
    </main>
  );
}
