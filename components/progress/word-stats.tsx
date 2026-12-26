import Link from 'next/link';
import type { WordFacts } from '@/lib/contract';
import { count } from '@/lib/client/format';
import { FactBadge, toneOf } from '../words/fact-badge';
import { BY, countBy, factName } from '../words/facts';

const SHOWN = 6;
const FORMAL = { informal: 'informal', neutral: 'neutral', formal: 'formal' } as const;

/** What kind of words the learner has. Every bar opens those words. */
export function WordStats({ facts }: { facts: WordFacts[] }) {
  const often = facts.filter((f) => f.common === 'very common' || f.common === 'common').length;
  const registers = (Object.keys(FORMAL) as (keyof typeof FORMAL)[]).map((r) => ({ r, n: facts.filter((f) => f.register === r).length })).filter((x) => x.n);
  return (
    <section style={{ gridColumn: '1/-1' }}>
      <h2>Your words</h2>
      <p className="sm muted num">{count(facts.length, 'word')}. {often} {often === 1 ? 'is' : 'are'} common in everyday use. {registers.map(({ r, n }) => `${n} ${FORMAL[r]}`).join(', ')}.</p>
      <div className="kindsof">
        {BY.map(({ by, label }) => {
          const all = countBy(facts, by);
          const most = Math.max(...all.map((c) => c.count), 1);
          return (
            <div key={by}>
              <h3>{label}</h3>
              <ul>
                {all.slice(0, SHOWN).map(({ value, count: n }) => (
                  <li key={value} className={toneOf(by, value)}><Link href={`/words?${by}=${encodeURIComponent(value)}`} prefetch={false} aria-label={`${factName(value)}: ${count(n, 'word')}`}><FactBadge by={by} value={value} /><span className="track"><i style={{ width: `${(n / most) * 100}%` }} /></span><b className="num">{n}</b></Link></li>
                ))}
              </ul>
              {all.length > SHOWN && <p className="sm muted">And {all.slice(SHOWN).map((c) => `${c.value} ${c.count}`).join(', ')}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
