import Link from 'next/link';
import { count } from '@/lib/client/format';
import type { Store } from '@/lib/store';
import { Frame } from '../frame';
import { Own } from '../common';
import { Icon } from '../icon';
import { useShell } from '../shell';

export type Learned = ReturnType<Store['learned']>;

/** What stayed: how many words are remembered, and the ones that keep slipping away. */
export function Memory({ learned: { known, learning: middle, new: fresh, hardest }, owned }: { learned: Learned; owned: number }) {
  const { learning, native } = useShell();
  if (!known && !middle && !fresh) return null;
  return (
    <section className="memory">
      <h2>What stayed with you</h2>
      <div className="big-ones">
        <div><span className="spot"><Icon name="mind" /></span><b className="num">{known}</b><span>{known === 1 ? 'word' : 'words'} you remember</span></div>
        <div><span className="spot"><Icon name="repeat" /></span><b className="num">{middle}</b><span>still learning</span></div>
        <div><span className="spot"><Icon name="sprout" /></span><b className="num">{fresh}</b><span>new</span></div>
        <Link href="/structures"><span className="spot"><Icon name="blocks" /></span><b className="num">{owned}</b><span>{owned === 1 ? 'structure' : 'structures'} you own</span></Link>
      </div>
      <div className="mix" aria-hidden="true">{known > 0 && <i className="known" style={{ flexGrow: known }} />}{middle > 0 && <i className="learning" style={{ flexGrow: middle }} />}{fresh > 0 && <i style={{ flexGrow: fresh }} />}</div>
      <p className="sm muted mt-3">A word counts as remembered once it can wait three weeks for its next review.</p>
      {hardest.length > 0 && (
        <div className="hardest">
          <h3>Your hardest words</h3>
          <ul className="rows">
            {hardest.map((w) => <li key={w.id}><Link href={`/words/${w.id}`} prefetch={false}><b lang={learning}><Frame term={w.term} /></b><Own still native={native} className="muted">{w.native}</Own><span className="sm muted num">forgotten {w.lapses === 1 ? 'once' : count(w.lapses, 'time')}</span></Link></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
