'use client';
// How much was studied today, out of the plan, and in all, out of the hours goal. It floats over every page, and can be dragged to any place.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { onStudy, refreshStudy, setStudy, studyNow, type Counting } from '@/lib/client/clock';
import { duration, hours } from '@/lib/client/format';
import type { StudyToday } from '@/lib/contract';
import { Icon } from './icon';

/** Its distance from the two nearest edges, so that it stays in its corner when the window changes. */
interface Place { side: 'left' | 'right'; edge: 'top' | 'bottom'; x: number; y: number }
const PLACE = 'study-meter';
/** Moving less than this is a click. */
const DRAG = 6;
const HIDDEN = ['/welcome', '/widget'];

const SAYS: Record<Counting, string> = {
  on: 'Counting now.',
  still: 'Paused. It goes on when you do.',
  off: 'This page isn’t study, so it doesn’t count.',
};

function placeKept(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE) ?? 'null') as Place | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch {
    return null;
  }
}

export function StudyMeter({ initial }: { initial: StudyToday }) {
  const path = usePathname();
  const live = useSyncExternalStore(onStudy, studyNow, () => null);
  // The server sends it again whenever the page is refreshed, as after logging study by hand.
  useEffect(() => { setStudy(initial); refreshStudy(); }, [initial]);

  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => setPlace(placeKept()), []);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const writing = useRef<Element | null>(null);

  if (HIDDEN.some((page) => path === page || path.startsWith(`${page}/`))) return null;

  const { seconds, plan, total, goalHours } = live ?? initial;
  const counting = live?.counting ?? 'off';
  const minutes = Math.floor(seconds / 60);
  const done = minutes >= plan;
  const all = total / 3600;

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    moved.current = false;
    if (e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    drag.current = { x: e.clientX, y: e.clientY, left: box.left, top: box.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    if (!from) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (!from.moved && Math.hypot(dx, dy) < DRAG) return;
    from.moved = moved.current = true;
    setOpen(false);
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const room = { x: document.documentElement.clientWidth - width, y: innerHeight - height };
    const left = Math.max(0, Math.min(room.x, from.left + dx));
    const top = Math.max(0, Math.min(room.y, from.top + dy));
    const side = left > room.x / 2 ? 'right' : 'left';
    const edge = top > room.y / 2 ? 'bottom' : 'top';
    setPlace({ side, edge, x: Math.round(side === 'left' ? left : room.x - left), y: Math.round(edge === 'top' ? top : room.y - top) });
  };
  const up = () => {
    if (drag.current?.moved && place) localStorage.setItem(PLACE, JSON.stringify(place));
    drag.current = null;
  };

  const style = place ? ({ '--x': `${place.x}px`, '--y': `${place.y}px` } as CSSProperties) : undefined;
  return (
    <Popover open={open} onOpenChange={(next) => { if (!moved.current) setOpen(next); }}>
      <PopoverTrigger asChild>
        <button type="button" className={place ? `meter at-${place.side} at-${place.edge}` : 'meter'} style={style} data-is={done ? 'done' : counting}
          aria-label={`Studied today: ${duration(minutes)} of ${duration(plan)}. In all: ${hours(all)} of ${goalHours} hours`}
          // The answer being written keeps the cursor.
          onMouseDown={(e) => { writing.current = document.activeElement; e.preventDefault(); }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <Ring part={plan ? seconds / 60 / plan : 1} done={done} />
          <span className="num meter-said">
            <span><b>{duration(minutes)}</b><span className="of"> of {duration(plan)}</span></span>
            <span className="meter-all"><b>{hours(all)}</b> of {goalHours} h</span>
            <span className="meter-line" aria-hidden="true"><i style={{ width: `${Math.min(100, (all / goalHours) * 100)}%` }} /></span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="meter-more" aria-label="Study today"
        onCloseAutoFocus={(e) => { if (writing.current instanceof HTMLElement && writing.current !== document.body && writing.current.isConnected) { e.preventDefault(); writing.current.focus(); } writing.current = null; }}>
        <h2>{done ? 'You did what you planned today' : `${duration(plan - minutes)} left today`}</h2>
        <p className="sm muted">{SAYS[counting]}</p>
        <p className="sm muted num">{all >= goalHours ? `You reached your ${goalHours} hours.` : `${hours(goalHours - all)} hours left to your goal.`}</p>
        <Link className={buttonVariants({ variant: 'secondary' })} href="/settings#daily"><Icon name="target" />Change the target</Link>
      </PopoverContent>
    </Popover>
  );
}

const R = 11;
const ROUND = 2 * Math.PI * R;
function Ring({ part, done }: { part: number; done: boolean }) {
  return (
    <span className="dial" aria-hidden="true">
      <svg viewBox="0 0 28 28"><circle cx="14" cy="14" r={R} />{part > 0 && <circle className="got" cx="14" cy="14" r={R} strokeDasharray={`${Math.min(1, part) * ROUND} ${ROUND}`} />}</svg>
      {done && <Icon name="check" />}
    </span>
  );
}
