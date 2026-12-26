import { flameOf } from '@/lib/core/streak';
import { cn } from '@/lib/utils';

const OUTER = 'M32 3c2 13 20 20 21 38 1 16-9 28-21 28S10 57 11 41c1-9 6-14 9-22 2 6 4 9 8 11 3-9 1-18 4-27z';
const INNER = 'M33 33c2 8 11 11 11 21 0 8-5 13-12 13s-12-5-12-12c0-7 5-10 7-15 1 4 2 5 4 6 2-4 1-9 2-13z';
const SIDES = 'M12 24c1 7-5 10-5 18 0 5 2 9 5 12 0-11 5-16 0-30zM53 18c-1 8 5 12 5 21 0 6-2 10-5 14 1-12-6-18 0-35z';
const SPARKS = [[10, 14, 2], [54, 9, 2.4], [45, 3, 1.5]] as const;

/** Grows and changes its colour with the streak. Frozen, it stands in a block of ice. */
export function Flame({ count, lit = true, frozen = false, className }: { count: number; /** Today counts already. */ lit?: boolean; frozen?: boolean; className?: string }) {
  const size = flameOf(count);
  return (
    <svg className={cn('flame', className)} viewBox="0 0 64 72" aria-hidden="true" data-size={size} data-is={frozen ? 'frozen' : !size ? 'out' : lit ? 'lit' : 'low'}>
      <g className="fl">
        {size >= 3 && <path className="sides" d={SIDES} />}
        <path className="outer" d={OUTER} />
        <path className="inner" d={INNER} />
        {size >= 4 && <path className="core" d="M32 50c1 4 5 5 5 10 0 4-2 6-5 6s-5-2-5-6c0-4 4-5 5-10z" />}
      </g>
      {size >= 4 && !frozen && SPARKS.slice(0, size === 5 ? 3 : 2).map(([x, y, r]) => <circle key={x} className="spark" cx={x} cy={y} r={r} />)}
      {frozen && (
        <g className="ice">
          <path className="block" d="M9 10 32 1l23 9 6 25-6 27-23 9-23-9-6-27z" />
          <path className="shine" d="M13 15l14-5.500M9 35l3-14M50 57l5-20M36 65l10-4" />
        </g>
      )}
    </svg>
  );
}
