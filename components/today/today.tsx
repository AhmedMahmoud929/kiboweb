'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { CardImage, NextStep, StoryToday } from '@/lib/contract';
import { LEARNING_INFO } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import type { Goals } from '@/lib/game-store';
import type { Counts, Progress } from '@/lib/store';
import { NextBadges } from '../goals/badges';
import { Day } from '../goals/day';
import { Icon, type IconName } from '../icon';
import { heldText, MoreToday } from '../more-today';
import { NextUp } from '../next-up';
import { Scene } from '../scene';
import { useShell } from '../shell';
import { altOf, Bar, Key } from '../common';
import { TodayStory } from '../stories/today-story';
import { Pyramid } from './pyramid';

export function Today({ counts, progress, goals, next, story, photo }: { next: NextStep | null; counts: Counts; progress: Progress; goals: Goals; story: StoryToday; photo: { image: CardImage; term: string } | null }) {
  const router = useRouter();
  /** Badges are shown first; an unlocked feature waits for them. */
  const [cheering, setCheering] = useState(goals.news.badges.length > 0);
  const { due, done, fresh, relearn, total, minutes, tomorrow, held } = counts;
  const waiting = heldText(held);
  const tomorrowText = tomorrow ? `Tomorrow: ${count(tomorrow, 'review')}.` : 'Nothing tomorrow either.';
  const chapter = story.state === 'ready' ? story.story?.chapter : null;
  useKeys({ Enter: due > 0 && (() => router.push('/review')) });
  const hero = (title: string, text: string, action: ReactNode, bar?: ReactNode) => <section className={photo ? 'hero' : 'hero solo'}><div><h1>{title}</h1><p>{text}</p>{bar}</div>{due > 0 && <Kinds fresh={fresh} relearn={relearn} rest={due - fresh - relearn} />}{action}</section>;
  const review = (label: string) => <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href="/review" autoFocus>{label}<Key>Enter</Key></Link>;
  const add = <Link className={buttonVariants({ variant: 'secondary' })} href="/add">Add words</Link>;
  // Once begun, the day is something to go on with, and not to start again.
  const top = due > 0 && done > 0
    ? hero(`${count(due, 'card')} left`, `${done} done today, about ${count(minutes, 'minute')} to go.${waiting && ` ${waiting}`}`, review('Continue'), <Bar label="Reviews done today" value={done} max={done + due} />)
    : due > 0
    ? hero(`${count(due, 'card')} today`, `About ${count(minutes, 'minute')}.${waiting && ` ${waiting}`}`,
      review('Start review'))
    : waiting
      ? hero(done ? 'Done for today' : 'Nothing for today', `${done ? `You did ${done}, which is your daily limit.` : 'Your daily limit is used up.'} ${waiting}`, <MoreToday held={held} />)
    : done > 0
      ? hero('All reviews done', `You did ${done} today. ${tomorrowText}`, chapter ? <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href={`/story/${chapter.id}`}>Read your story</Link> : add)
    : total > 0
      ? hero('Nothing due now', tomorrowText, add)
      : hero('Start with a few words', 'Paste words you met this week. Cards are made for you.', add);
  return (
    <main className="wrap">
      <div className="today">
        {photo ? <Scene image={photo.image} alt={altOf(photo.image, photo.term)}>{top}</Scene> : top}
        <Day streak={progress.streak} week={progress.days.slice(-7)} goals={goals} onCheered={() => setCheering(false)} />
        <Ready />
        {next && total > 0 && <NextUp step={next} action />}
        <TodayStory initial={story} quiet={cheering} />
        <Pyramid progress={progress} />
        <div className="duo"><NextBadges badges={goals.badges} /><QuickAdd /></div>
      </div>
    </main>
  );
}

/** The cards of today by kind, with the names, the order and the colors of Anki. */
function Kinds({ fresh, relearn, rest }: { fresh: number; relearn: number; rest: number }) {
  const kind = (name: string, n: number, about: string) => <div className={n ? `k-${name.toLowerCase()}` : undefined} title={about}><dt>{name}</dt><dd className="num">{n}</dd></div>;
  return <dl className="counts">{kind('New', fresh, 'Words you never reviewed')}{kind('Learn', relearn, 'Words you forgot the last time')}{kind('Due', rest, 'Words to review again')}</dl>;
}

function Ready() {
  const { batch: { cards, stopped } } = useShell();
  const ready = cards.filter((c) => c.status === 'draft').length;
  const failed = cards.filter((c) => c.status === 'failed').length;
  const row = (icon: IconName, strong: string, text: string, href: string, action: string) => <div className="ready led"><span className="spot"><Icon name={icon} /></span><p><strong className="font-medium">{strong}</strong> {text}</p><Link className={buttonVariants({ variant: 'secondary' })} href={href}>{action}</Link></div>;
  if (ready) return row('cards', ready === 1 ? '1 new card is ready.' : `${ready} new cards are ready.`, `Check ${ready === 1 ? 'it before it joins' : 'them before they join'} your words.`, '/add/check', ready === 1 ? 'Check card' : 'Check cards');
  if (stopped) return row('alert', problemOf(stopped.reason, stopped.provider).title, 'Your new cards are waiting.', '/add/progress', 'See the cards');
  if (failed) return row('alert', failed === 1 ? '1 new word needs a look.' : `${failed} new words need a look.`, '', '/add/check', failed === 1 ? 'Fix it' : 'Fix them');
  return null;
}

function QuickAdd() {
  const { refreshBatch, learning } = useShell();
  const oneWord = `One ${LEARNING_INFO[learning].name} word`;
  const [word, setWord] = useState('');
  const [status, setStatus] = useState<{ word: string; text: string } | null>(null);
  const [error, setError] = useState('');
  const add = async () => {
    const text = word.trim();
    if (!text) return;
    setError('');
    try {
      const { added } = await api<{ added: number }>('POST', 'words', { word: text });
      if (!added) return setError(`You already have “${text}”.`);
      setStatus({ word: text, text: 'It will wait here for your check.' });
      setWord('');
      refreshBatch();
    } catch (e) {
      setError(messageOf(e));
    }
  };
  return (
    <section>
      <h2>Quick add</h2>
      <form className="quick" onSubmit={(event) => { event.preventDefault(); void add(); }}>
        <label className="sr" htmlFor="quick">{oneWord}</label>
        <Input id="quick" lang={learning} maxLength={60} placeholder={oneWord} autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
        <Button variant="secondary">Add</Button>
      </form>
      <p className={error ? 'sm err' : 'sm muted'} role="status">
        {error || (status ? <><span className="text-foreground">Making a card for “{status.word}”.</span> {status.text}</> : 'The card is made for you. You check it before it joins your words.')}
      </p>
    </section>
  );
}
