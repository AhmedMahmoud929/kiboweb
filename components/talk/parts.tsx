'use client';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { TalkFix, TalkRound, TalkRow, TalkScene } from '@/lib/contract';
import { draw } from '@/lib/core/drawing';
import type { Speaker } from '@/lib/client/voice';
import type { Reason } from '@/lib/core/errors';
import { mannerOf } from '@/lib/core/manners';
import { frameText } from '@/lib/core/frame';
import { isMended, usedIn } from '@/lib/core/talk';
import { letters } from '@/lib/core/term';
import { tongueOf } from '@/lib/languages';
import { cn } from '@/lib/utils';
import { Key, own, Own } from '../common';
import { Icon } from '../icon';

/** The photo of a scene, and a drawing until there is one. */
export const picturesOf = (image: string | null, title: string) => [...(image ? [image] : []), `data:image/svg+xml,${encodeURIComponent(draw(title, []))}`];

/** Trying again helps only after another provider was chosen, or its key put right. */
export const needsProvider = (reason: Reason | undefined) => reason === 'limit' || reason === 'day' || reason === 'not_free' || reason === 'bad_key' || reason === 'no_key';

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

/** Whose voice reads the partner's lines. */
export const speakerOf = (scene: TalkScene): Speaker => ({ name: scene.partner?.name ?? 'Sam', voice: scene.partner?.voice, pace: mannerOf(scene).pace });

const TONES = ['is-noun', 'is-verb', 'is-adjective', 'is-idiom', 'is-phrase'];
/** The partner's first letter, in a color of their own. */
export const Face = ({ name }: { name: string }) => <span className={`face ${TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length]}`} aria-hidden="true">{name.slice(0, 1)}</span>;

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
export const Goals = ({ talk, reached, told = false }: { talk: TalkRow; reached: number[]; /** There is time to read them: their words can be tapped. */ told?: boolean }) => {
  const next = talk.scene.goals.findIndex((_, i) => !reached.includes(i));
  if (!talk.scene.goals.length) return null;
  return (
    <ol className="aims" aria-label="What to get done" {...own(tongueOf(talk.scene.goals.join(' '), talk))}>
      {talk.scene.goals.map((g, i) => <li key={g} className={cn(reached.includes(i) && 'done', i === next && 'next')}><span className="n" aria-hidden="true">{reached.includes(i) ? <Icon name="check" /> : i + 1}</span>{told ? <Own as="span" native={talk.native}>{g}</Own> : <span>{g}</span>}{reached.includes(i) && <span className="sr" lang="en"> done</span>}</li>)}
    </ol>
  );
};

/** Goals that the last feedback did not find. The version after it is not read again, so they are only named. */
export function Missing({ talk, before, label }: { talk: TalkRow; before: number; label: string }) {
  const read = talk.rounds.filter((r) => r.number < before && r.review).at(-1);
  const open = read ? talk.scene.goals.filter((_, i) => !read.reached.includes(i)) : [];
  return open.length > 0 && <div className="missing"><p className="sm muted">{label}</p>{open.map((g) => <Own key={g} native={talk.native}>{g}</Own>)}</div>;
}

/** The learner's words that fit here, and what was repaired last time, ticked once they are used. */
export function ToUse({ talk, fixes, text }: { talk: TalkRow; fixes: TalkFix[]; text: string }) {
  const { learning, native, scene: { words } } = talk;
  const group = (label: string, items: { key: string; show: string; native?: string; used: boolean }[]) => items.length > 0 && (
    <div>
      <p className="sm muted">{label}</p>
      <ul>{items.map((i) => <li key={i.key} className={i.used ? 'used' : undefined}>{i.used && <Icon name="check" />}<span lang={learning} dir="ltr">{i.show}</span>{i.native && <Own still native={native} className="sm muted">{i.native}</Own>}{i.used && <span className="sr">used</span>}</li>)}</ul>
    </div>
  );
  if (!fixes.length && !words.length) return null;
  return (
    <div className="to-use">
      {group('Repaired last time', fixes.map((f) => ({ key: f.id, show: f.to, used: isMended(text, f) })))}
      {group(fixes.length ? 'Your words' : 'Your words, if they fit', words.map((w) => ({ key: w.term, show: frameText(w.term), native: w.native, used: usedIn(text, w.term, learning) })))}
    </div>
  );
}
