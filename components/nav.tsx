'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import type { Profile } from '@/lib/contract';
import { Logotype, useMedia } from './common';
import { Flame } from './goals/flame';
import { Icon, type IconName } from './icon';
import { LanguageMenu } from './languages/menu';
import { useShell } from './shell';

/** The settings have their own button, and lead to the AI usage. */
const PAGES = [['/', 'Today'], ['/words', 'My words'], ['/talk', 'Speak'], ['/library', 'Library'], ['/studio', 'Studio'], ['/structures', 'Structures'], ['/stories', 'Stories'], ['/progress', 'Progress']] as const;
/** Adding words is in the header, and Today leads to the stories. */
const TABS: [string, string, IconName][] = [['/', 'Today', 'home'], ['/words', 'My words', 'list'], ['/talk', 'Speak', 'speaking'], ['/library', 'Library', 'play'], ['/structures', 'Structures', 'blocks'], ['/progress', 'Progress', 'chart']];

/** Stories get their place here once they were set up. */
export function Nav({ profiles, stories, streak }: { profiles: Profile[]; stories: boolean; streak: { count: number; frozen: boolean; done: boolean } }) {
  const path = usePathname();
  const here = (href: string) => ((href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`)) ? 'page' as const : undefined);
  const { batch, theme, setTheme } = useShell();
  const night = useMedia('(prefers-color-scheme: dark)');
  const dark = theme === 'system' ? night : theme === 'dark';
  const left = batch.stopped ? 0 : batch.cards.filter((c) => c.status === 'queued' || c.status === 'making').length;
  return (
    <>
      <header className="nav">
        <Link className="brand" href="/"><Logotype /></Link>
        <nav aria-label="Main">{PAGES.filter(([href]) => href !== '/stories' || stories).map(([href, name]) => <Link key={href} href={href} aria-current={here(href)}>{name}</Link>)}</nav>
        <div className="end">
          <LanguageMenu profiles={profiles} />
          {left > 0 && path !== '/add/progress' && <Link className={buttonVariants({ variant: 'ghost', className: 'num' })} href="/add/progress"><span className="spin" />Making {left}</Link>}
          {streak.count > 0 && <Link className="nav-streak num" href="/progress#badges" aria-label={`${streak.count}-day streak${streak.frozen ? ', frozen' : ''}`}><Flame count={streak.count} lit={streak.done} frozen={streak.frozen} />{streak.count}</Link>}
          <Button type="button" variant="ghost" size="icon" className="theme" aria-label={dark ? 'Switch to light' : 'Switch to dark'} title={dark ? 'Switch to light' : 'Switch to dark'} onClick={() => setTheme(dark ? 'light' : 'dark')}><span className="moon"><Icon name="moon" /></span><span className="sun"><Icon name="sun" /></span></Button>
          <Link className={buttonVariants({ variant: 'secondary', className: 'add stays' })} href="/add" aria-label="Add words"><Icon name="plus" /><span className="t">Add words</span></Link>
          <Link className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'gear' })} href="/settings" aria-label="Settings" title="Settings" aria-current={here('/settings') ?? here('/usage')}><Icon name="sliders" /></Link>
        </div>
      </header>
      <nav className="tabs" aria-label="Main, phone">{TABS.map(([href, name, icon]) => <Link key={href} href={href} aria-current={here(href)}><Icon name={icon} />{name}</Link>)}</nav>
    </>
  );
}
