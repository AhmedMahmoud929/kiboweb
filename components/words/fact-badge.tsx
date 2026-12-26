import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { WORD_TYPES, type WordFacts } from '@/lib/contract';
import { Icon, type IconName } from '../icon';
import { factName, type By } from './facts';

/** One icon for each topic, the same everywhere. */
export const TOPIC_ICONS: Record<WordFacts['topic'], IconName> = {
  'daily life': 'coffee', people: 'people', feelings: 'heart', health: 'pulse', food: 'food', home: 'home', travel: 'plane', work: 'work', money: 'money',
  study: 'study', technology: 'tech', nature: 'nature', culture: 'culture', society: 'society', ideas: 'hint',
};
const isTopic = (value: string): value is WordFacts['topic'] => value in TOPIC_ICONS;

/** The color of a fact: every type has its own, a higher level is darker, and a topic has a picture in place of a color. */
export const toneOf = (by: By, value: string) => (by === 'topic' ? 'of-topic' : `${by === 'cefr' ? 'of-level' : 'of-type'} is-${value.replace(' ', '-').toLowerCase()}`);
export const TopicIcon = ({ topic }: { topic: string }) => isTopic(topic) && <Icon name={TOPIC_ICONS[topic]} />;

export const FactBadge = ({ by, value, children }: { by: By; value: string; children?: ReactNode }) => (
  <Badge className={toneOf(by, value)}>{by === 'topic' && <TopicIcon topic={value} />}{factName(value)}{children}</Badge>
);
/** The type as the card tells it, for a word without facts. */
export const TypeBadge = ({ pos }: { pos: string }) => ((WORD_TYPES as readonly string[]).includes(pos.toLowerCase()) ? <FactBadge by="type" value={pos.toLowerCase()} /> : <Badge className="of-type is-other">{pos}</Badge>);

/** Leads to the other words of its kind. */
export const FactLink = ({ by, value }: { by: By; value: string }) => (
  <Link className="fact-link" href={`/words?${by}=${encodeURIComponent(value)}`} prefetch={false} title={`Your other words: ${factName(value)}`}><FactBadge by={by} value={value} /></Link>
);
