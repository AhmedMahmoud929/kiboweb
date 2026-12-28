'use client';
import { memo, useEffect, useRef } from 'react';
import type { Video } from '@/lib/contract';
import { marked } from '@/lib/core/episodes';
import type { Portion } from '@/lib/core/shows';
import type { Learning } from '@/lib/languages';
import { asksMeaning, Sentence } from '../sentence';
import { useKnownTerms } from '../shell';
import { clockTime } from './words';

type Line = Video['cues'][number];
/** How long the text stays where the learner scrolled it. */
const LEAVE_MS = 5000;

const Said = memo(function Said({ line, on, terms, learning, part, onPlay }: { line: Line; learning: Learning; /** The part of a long episode that begins here. */ part: string | null; on: boolean; terms: string[]; onPlay: ((at: number) => void) | null }) {
  return (
    <li className={on ? 'now' : undefined} aria-current={on || undefined}>
      {part && <h3 className="num">{part}</h3>}
      {onPlay && <button type="button" className="num" aria-label={`Play from ${clockTime(line.from)}`} onClick={() => onPlay(line.from)}>{clockTime(line.from)}</button>}
      <p><Sentence text={marked(line.text, terms, learning)} learning={learning} /></p>
    </li>
  );
});

/** What is said, a sentence a line. The one being said is followed, unless the learner is reading somewhere else. */
export function Lines({ lines, terms: mine, learning, parts = [], now, onPlay, onWord }: { lines: Line[]; learning: Learning; parts?: Portion[]; terms: string[]; now: number; onPlay: ((at: number) => void) | null; /** A word was tapped. */ onWord?: () => void }) {
  const terms = useKnownTerms(mine);
  const box = useRef<HTMLOListElement>(null);
  const moved = useRef(0);
  useEffect(() => {
    const el = box.current;
    const line = el?.children[now] as HTMLElement | undefined;
    if (!el || !line || Date.now() - moved.current < LEAVE_MS || document.querySelector('[data-layer]')) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (el.scrollHeight > el.clientHeight + 1) {
      el.scrollTo({ top: line.offsetTop - el.clientHeight / 3, behavior });
      return;
    }
    // On a phone the text is part of the page, below the video that stays.
    const held = document.querySelector('.episode .keys')?.getBoundingClientRect().bottom ?? 0;
    window.scrollBy({ top: line.getBoundingClientRect().top - held - 24, behavior });
  }, [now]);
  useEffect(() => {
    const touched = () => { moved.current = Date.now(); };
    window.addEventListener('touchmove', touched, { passive: true });
    return () => window.removeEventListener('touchmove', touched);
  }, []);
  const move = () => { moved.current = Date.now(); };
  const timed = lines.some((l) => l.to > 0);
  const heading = (line: number) => { const at = parts.findIndex((p) => p.line === line); return at < 0 ? null : `Part ${at + 1}, from ${timed ? '' : 'about '}${clockTime(parts[at]?.from ?? 0)}`; };
  return (
    <ol className="lines" data-reading ref={box} onWheel={move} onClickCapture={(e) => { if (asksMeaning(e.target)) onWord?.(); }}>
      {lines.map((l, i) => <Said key={i} line={l} learning={learning} part={heading(i)} on={i === now} terms={terms} onPlay={onPlay} />)}
    </ol>
  );
}
