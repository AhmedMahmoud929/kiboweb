import type { Worth } from '@/lib/contract';
import type { Learning, Native } from '@/lib/languages';
import { Own } from '../common';
import { Icon, type IconName } from '../icon';

const VERDICTS: Record<Worth['verdict'], [IconName, string]> = { learn: ['check', 'Worth learning'], understand: ['show', 'Just understand it'], skip: ['x', 'Not worth learning'] };

/** Whether to learn a new word at all, why, and what people say instead. */
export function WorthIt({ worth: { verdict, why, instead }, have, native, learning }: { worth: Worth; have: boolean; native: Native; learning: Learning }) {
  const [icon, label] = VERDICTS[verdict];
  return (
    <div className={`worth is-${verdict}`}>
      <b><Icon name={icon} />{label}</b>
      <Own still native={native}>{why}</Own>
      {instead && <p>People say <b lang={learning}>{instead}</b>{have && ', which you already have'}</p>}
    </div>
  );
}
