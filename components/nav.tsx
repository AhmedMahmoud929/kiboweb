'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { count } from '@/lib/client/format';
import type { Profile } from '@/lib/contract';
import { Logotype, useMedia } from './common';
import { Flame } from './goals/flame';
import { Icon, type IconName } from './icon';
import { LanguageMenu } from './languages/menu';
import { useShell } from './shell';

/** The settings have their own button, and lead to the AI usage. */
const PAGES: [string, string, IconName][] = [['/', 'Today', 'home'], ['/words', 'My words', 'list'], ['/talk', 'Speak', 'speaking'], ['/library', 'Library', 'play'], ['/studio', 'Studio', 'music'], ['/structures', 'Structures', 'blocks'], ['/stories', 'Stories', 'reading'], ['/progress', 'Progress', 'chart']];
/** On a phone six fit: adding words is in the header, and Today leads to the stories. */
const TABS = PAGES.filter(([href]) => href !== '/studio' && href !== '/stories');

const isHere = (path: string, href: string) => ((href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`)) ? 'page' as const : undefined);

/** The pages, in a column beside the page. Stories get their place here once they were set up. */
export function Links({ stories }: { stories: boolean }) {
  const path = usePathname();
  const { batch: { notes } } = useShell();
  return <nav className="links" aria-label="Main">{PAGES.filter(([href]) => href !== '/stories' || stories).map(([href, name, icon]) => <Link key={href} href={href} aria-current={isHere(path, href)}><Icon name={icon} />{name}{href === '/words' && notes.length > 0 && <span className="n num" title={`${count(notes.length, 'word')} you noted`}>{notes.length}<span className="sr"> noted</span></span>}</Link>)}</nav>;
}

/** The browser's own list of visited pages, which TypeScript does not describe yet. An older browser has none, and both buttons stay on. */
const visited = () => (window as unknown as { navigation?: EventTarget & { canGoBack: boolean; canGoForward: boolean } }).navigation;
function onMove(change: () => void) {
  const pages = visited();
  pages?.addEventListener('currententrychange', change);
  return () => pages?.removeEventListener('currententrychange', change);
}

/** To the page before and after this one: the program's own window has no buttons for it. */
function Steps() {
  const router = useRouter();
  const back = useSyncExternalStore(onMove, () => visited()?.canGoBack ?? true, () => false);
  const forward = useSyncExternalStore(onMove, () => visited()?.canGoForward ?? true, () => false);
  return (
    <div className="to-and-fro">
      <Button type="button" variant="ghost" size="icon" aria-label="Back" title="Back" disabled={!back} onClick={() => router.back()}><Icon name="left" /></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Forward" title="Forward" disabled={!forward} onClick={() => router.forward()}><Icon name="right" /></Button>
    </div>
  );
}

export function Nav({ profiles, streak }: { profiles: Profile[]; streak: { count: number; frozen: boolean; done: boolean } }) {
  const path = usePathname();
  const here = (href: string) => isHere(path, href);
  const { batch, theme, setTheme } = useShell();
  const night = useMedia('(prefers-color-scheme: dark)');
  const dark = theme === 'system' ? night : theme === 'dark';
  const left = batch.stopped ? 0 : batch.cards.filter((c) => c.status === 'queued' || c.status === 'making').length;
  return (
    <>
      <header className="nav">
        <Link className="brand" href="/"><Logotype /></Link>
        <Steps />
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
