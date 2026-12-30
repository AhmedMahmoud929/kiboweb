import { Badge } from '@/components/ui/badge';
import type { Cefr, Worth } from '@/lib/contract';
import type { Learning, Native } from '@/lib/languages';
import { Own } from '../common';
import { Frame } from '../frame';
import { Icon, type IconName } from '../icon';
import { FactBadge } from './fact-badge';

const VERDICTS: Record<Worth['verdict'], [IconName, string]> = { learn: ['check', 'Worth learning'], understand: ['show', 'Just understand'], skip: ['x', 'Don’t bother'] };

/** Whether to learn something at all, in one look: green, yellow or red. */
export function WorthBadge({ verdict }: Pick<Worth, 'verdict'>) {
  const [icon, label] = VERDICTS[verdict];
  return <Badge className={`of-worth is-${verdict}`}><Icon name={icon} />{label}</Badge>;
}

/** Why, and what people say instead. */
export const WorthWhy = ({ worth: { why, instead }, have = false, native, learning }: { worth: Worth; have?: boolean; native: Native; learning: Learning }) => (
  <div className="worth">
    <Own still native={native}>{why}</Own>
    {instead && <p>People say <b lang={learning}><Frame term={instead} /></b>{have && ', which you already have'}</p>}
  </div>
);

/** The level and the verdict of a structure. Nothing until it has them. */
export const StructureTags = ({ cefr, worth }: { cefr?: Cefr | null | undefined; worth?: Worth | null | undefined }) => (cefr || worth) && (
  <span className="tags">{cefr && <FactBadge by="cefr" value={cefr} />}{worth && <WorthBadge verdict={worth.verdict} />}</span>
);
