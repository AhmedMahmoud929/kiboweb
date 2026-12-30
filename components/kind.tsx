import type { PromptKind, Situation } from '@/lib/contract';
import { kindOf } from '@/lib/core/kinds';
import type { Tongues } from '@/lib/languages';
import { Icon, type IconName } from './icon';

const KINDS: Record<PromptKind, { name: string; icon: IconName }> = {
  moment: { name: 'Situation', icon: 'people' }, tell: { name: 'Tell what happened', icon: 'speaking' }, write: { name: 'Write', icon: 'edit' }, translate: { name: 'Translate', icon: 'translate' },
};

/** What is asked for, above the question itself. */
export function KindTag({ situation, data }: { situation: Situation; data: Tongues }) {
  const { name, icon } = KINDS[kindOf(situation, data)];
  return <span className="kind" lang="en" dir="ltr"><Icon name={icon} />{name}</span>;
}
