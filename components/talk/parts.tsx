'use client';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { TalkFix, TalkRound, TalkRow } from '@/lib/contract';
import { has } from '@/lib/core/check';
import { draw } from '@/lib/core/drawing';
import { frameText } from '@/lib/core/frame';
import { usedIn } from '@/lib/core/talk';
import { letters } from '@/lib/core/term';
import { cn } from '@/lib/utils';
import { Key, own, Own } from '../common';
import { Icon } from '../icon';

/** The photo of a scene, and a drawing until there is one. */
export const picturesOf = (image: string | null, title: string) => [...(image ? [image] : []), `data:image/svg+xml,${encodeURIComponent(draw(title, []))}`];

export const mineOf = (turns: TalkRound['turns']) => turns.filter((t) => t.by === 'me').map((t) => t.text).join('\n');
/** The repairs of the last feedback before this round. */
export const lessonsOf = (talk: TalkRow, round: Pick<TalkRound, 'number'>): TalkFix[] => talk.rounds.filter((r) => r.number < round.number && r.review).at(-1)?.review?.fixes ?? [];
/** Two mistakes in one sentence have the same better sentence: they are shown once, with a reason for each. */
export const bySentence = (fixes: TalkFix[]): [TalkFix, ...TalkFix[]][] => {
  const groups = new Map<string, [TalkFix, ...TalkFix[]]>();
  for (const f of fixes) {
    const key = letters(f.better);
    const group = groups.get(key);
    if (group) group.push(f); else groups.set(key, [f]);
  }
  return [...groups.values()];
};
export const isUsed = (text: string, fix: TalkFix) => has(text, fix.to);

export function Top({ label = 'End', onEnd, middle, right, esc = true }: { label?: string; onEnd: () => void; middle?: ReactNode; right?: ReactNode; /** Whether Esc does this now. */ esc?: boolean }) {
  return (
    <header className="top">
      <Button type="button" variant="ghost" aria-label={label} onClick={onEnd}><Icon name="x" /><span className="t">{label}</span>{esc && <Key>Esc</Key>}</Button>
      {middle ?? <span />}
      <span className="sm muted num">{right}</span>
    </header>
  );
}

/** What to get done, ticked as it happens. */
export const Goals = ({ talk, reached }: { talk: TalkRow; reached: number[] }) => {
  const next = talk.scene.goals.findIndex((_, i) => !reached.includes(i));
  if (!talk.scene.goals.length) return null;
  return (
    <ol className="aims" aria-label="What to get done" {...own(talk.native)}>
      {talk.scene.goals.map((g, i) => <li key={g} className={cn(reached.includes(i) && 'done', i === next && 'next')}><span className="n" aria-hidden="true">{reached.includes(i) ? <Icon name="check" /> : i + 1}</span><span>{g}</span>{reached.includes(i) && <span className="sr" lang="en"> done</span>}</li>)}
    </ol>
  );
};

/** The learner's words that fit here, and what was repaired last time, ticked once they are used. */
export function ToUse({ talk, fixes, text }: { talk: TalkRow; fixes: TalkFix[]; text: string }) {
  const { words } = talk.scene;
  const items = [...fixes.map((f) => ({ key: f.id, show: f.to, native: null, used: isUsed(text, f) })), ...words.map((w) => ({ key: w.term, show: frameText(w.term), native: w.native, used: usedIn(text, w.term, talk.learning) }))];
  if (!items.length) return null;
  return (
    <div className="to-use">
      <p className="sm muted">{fixes.length ? 'Try to use, this time' : 'Your words, if they fit'}</p>
      <ul>{items.map((i) => <li key={i.key} className={i.used ? 'used' : undefined}>{i.used && <Icon name="check" />}<span lang={talk.learning} dir="ltr">{i.show}</span>{i.native && <Own native={talk.native} className="sm muted">{i.native}</Own>}{i.used && <span className="sr">used</span>}</li>)}</ul>
    </div>
  );
}
