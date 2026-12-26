'use client';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import type { NextStep } from '@/lib/contract';
import { Icon, type IconName } from './icon';
import { useShell } from './shell';

export const GO_ON: Record<NextStep['kind'], string> = { story: 'Read today’s chapter', structure: 'Say one more line', lesson: 'Learn this structure', episode: 'Go on watching', talk: 'Start talking' };
const ICONS: Record<NextStep['kind'], IconName> = { story: 'reading', structure: 'blocks', lesson: 'blocks', episode: 'watching', talk: 'speaking' };

/** Something that was begun and is worth going on with. `action` adds its own button; without it the page has one. */
export function NextUp({ step: { kind, title, left, href, image }, action }: { step: NextStep; action?: boolean }) {
  const { learning } = useShell();
  return (
    <section className="ready nextup" aria-label="Go on with">
      <span className="thumb">
        <Icon name={ICONS[kind]} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img src={image} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
      </span>
      <p><strong className="font-medium" lang={learning}>{title}</strong><br /><span className="sm muted num">{left}</span></p>
      {action && <Link className={buttonVariants({ variant: 'secondary' })} href={href}>{GO_ON[kind]}</Link>}
    </section>
  );
}
