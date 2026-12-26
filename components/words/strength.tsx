import { STRENGTHS, type Strength } from '@/lib/contract';

export const STRENGTH_NAMES: Record<Strength, string> = { new: 'New', learning: 'Still learning', known: 'You remember it' };

/** How well a word is remembered, in three steps. `bare` when its name is written beside it. */
export const StrengthBar = ({ is, bare }: { is: Strength; bare?: boolean }) => (
  <span className="str" title={bare ? undefined : STRENGTH_NAMES[is]}>
    {!bare && <span className="sr">{STRENGTH_NAMES[is]}</span>}
    {STRENGTHS.map((s, i) => <i key={s} className={i <= STRENGTHS.indexOf(is) ? 'on' : undefined} />)}
  </span>
);
