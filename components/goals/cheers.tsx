'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/lib/client/api';
import { fanfare } from '@/lib/client/fanfare';
import { BADGES, type BadgeId } from '@/lib/core/goals';
import type { Goals } from '@/lib/game-store';
import { useShell } from '../shell';
import { Confetti } from '../stories/confetti';
import { BadgeArt, LIGHT } from './badge';
import { FOR } from './words';

type News = Goals['news'];

/** News is told once: it is kept here while it is shown, and the server is told at once. */
export function useNews({ news }: Goals): News {
  const [kept, keep] = useState(news);
  useEffect(() => {
    if (!news.day && !news.tasks && !news.badges.length) return;
    keep((old) => ({ day: old.day || news.day, tasks: old.tasks || news.tasks, badges: [...new Set([...old.badges, ...news.badges])] }));
    // When this fails it is told once more, which hurts nobody.
    api('POST', 'goals', news).catch(() => {});
  }, [news]);
  return kept;
}

/** Shows badges that were just earned, one after the other, and throws confetti for a day with all its tasks done. */
export function Cheers({ goals, onClose }: { goals: Goals; onClose?: () => void }) {
  const news = useNews(goals);
  const [shown, setShown] = useState<BadgeId[]>([]);
  const waiting = BADGES.filter((b) => news.badges.includes(b.id) && !shown.includes(b.id));
  const [badge] = waiting;
  const { sounds } = useShell();
  const id = badge?.id;
  const nth = shown.length;
  useEffect(() => (id && sounds ? fanfare(nth) : undefined), [id, nth, sounds]);
  if (!badge) return news.tasks && !shown.length ? <Confetti /> : null;
  const last = waiting.length === 1;
  const close = () => { setShown(news.badges); onClose?.(); };
  const next = () => (last ? close() : setShown([...shown, badge.id]));
  const [middle, edge] = LIGHT[badge.id];
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="won" style={{ '--middle': middle, '--edge': edge } as CSSProperties} onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-first]')?.focus(); }}>
        <Rays />
        <Confetti key={badge.id} />
        <div className="prize" key={`${badge.id}-prize`} aria-live="polite">
          <p>New badge{news.badges.length > 1 && <span className="num"> {news.badges.length - waiting.length + 1} of {news.badges.length}</span>}</p>
          <BadgeArt id={badge.id} earned />
          <DialogTitle>{badge.name}</DialogTitle>
          <p>{FOR[badge.of](badge.need)}</p>
        </div>
        <div className="acts">
          {!last && <Button type="button" variant="ghost" onClick={close}>Skip</Button>}
          <Button type="button" variant="secondary" size="lg" data-first="" onClick={next}>{last ? 'Nice' : 'Next badge'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const RAYS = 14;
const Rays = () => (
  <svg className="rays" viewBox="-100 -100 200 200" aria-hidden="true">
    {Array.from({ length: RAYS }, (_, i) => <path key={i} d="M0 0-8-100H8z" transform={`rotate(${(i * 360) / RAYS})`} />)}
  </svg>
);
