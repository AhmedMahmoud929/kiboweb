'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import type { BatchCard, CardImage, NextStep, StoryToday } from '@/lib/contract';
import { frameText } from '@/lib/core/frame';
import { LEARNING_INFO } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import type { Goals } from '@/lib/game-store';
import type { Counts as Numbers, Progress } from '@/lib/store';
import { Counts } from '../counts';
import { NextBadges } from '../goals/badges';
import { Day } from '../goals/day';
import type { IconName } from '../icon';
import { heldText, MoreToday } from '../more-today';
import { GO_ON } from '../next-up';
import { Scene } from '../scene';
import { useShell } from '../shell';
import { altOf, Bar, Key } from '../common';
import { TodayStory } from '../stories/today-story';
import { Door, Fan, Photo, type Tone } from './door';
import { Pyramid } from './pyramid';

export function Today({ counts, progress, goals, next, story, photo }: { next: NextStep | null; counts: Numbers; progress: Progress; goals: Goals; story: StoryToday; photo: { image: CardImage; term: string } | null }) {
  const router = useRouter();
  /** Badges are shown first; an unlocked feature waits for them. */
  const [cheering, setCheering] = useState(goals.news.badges.length > 0);
  const { due, done, fresh, relearn, total, minutes, tomorrow, held } = counts;
  const waiting = heldText(held);
  const tomorrowText = tomorrow ? `Tomorrow: ${count(tomorrow, 'review')}.` : 'Nothing tomorrow either.';
  const chapter = story.state === 'ready' ? story.story?.chapter : null;
  useKeys({ Enter: due > 0 && (() => router.push('/review')) });
  const hero = (title: string, text: string, action: ReactNode, bar?: ReactNode) => <section className={photo ? 'hero' : 'hero solo'}><div><h1>{title}</h1><p>{text}</p>{bar}</div>{due > 0 && <Counts of={{ new: fresh, learn: relearn, due: due - fresh - relearn }} />}{action}</section>;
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
        <div className="doors">
          <Ready />
          {next && total > 0 && <Begun step={next} />}
          <TodayStory initial={story} quiet={cheering} />
        </div>
        <Pyramid progress={progress} />
        <div className="duo"><NextBadges badges={goals.badges} /><QuickAdd /></div>
      </div>
    </main>
  );
}

const AT: Record<NextStep['kind'], { tone: Tone; icon: IconName; label: string; drawing: string }> = {
  story: { tone: 'story', icon: 'reading', label: 'Story', drawing: '/badges/chapters-1.svg' },
  structure: { tone: 'structure', icon: 'blocks', label: 'Structure', drawing: '/badges/owned-5.svg' },
  lesson: { tone: 'structure', icon: 'blocks', label: 'Structure', drawing: '/badges/owned-5.svg' },
  episode: { tone: 'watch', icon: 'watching', label: 'Library', drawing: '/badges/episodes-10.svg' },
  talk: { tone: 'talk', icon: 'speaking', label: 'Speak', drawing: '/badges/aloud-10.svg' },
};

/** Something that was begun, or the next thing to begin. */
function Begun({ step: { kind, title, left, href, image } }: { step: NextStep }) {
  const { learning } = useShell();
  const { drawing, ...look } = AT[kind];
  return <Door {...look} art={<Photo src={image} drawing={drawing} />} title={title} lang={learning} action={<Link className={buttonVariants({ variant: 'secondary' })} href={href}>{GO_ON[kind]}</Link>}>{left}</Door>;
}

/** The new cards that wait for the learner, as a hand of cards. */
function Ready() {
  const { batch: { cards, stopped } } = useShell();
  const drafts = cards.filter((c) => c.status === 'draft');
  const failed = cards.filter((c) => c.status === 'failed');
  const door = (tone: Tone, shown: BatchCard[], title: string, text: string, href: string, action: string) => (
    <Door tone={tone} icon={tone === 'cards' ? 'cards' : 'alert'} label="New cards" title={title} action={<Link className={buttonVariants({ variant: 'secondary' })} href={href}>{action}</Link>}
      art={<Fan cards={shown.map((c) => ({ id: c.id, word: c.data ? frameText(c.data.term) : c.input, lang: c.learning, photo: c.data?.image?.url ?? c.photo }))} />}>{text}</Door>
  );
  if (drafts.length) return door('cards', drafts, drafts.length === 1 ? '1 new card is ready' : `${drafts.length} new cards are ready`, `Check ${drafts.length === 1 ? 'it before it joins' : 'them before they join'} your words.`, '/add/check', drafts.length === 1 ? 'Check card' : 'Check cards');
  if (stopped) return door('trouble', cards, problemOf(stopped.reason, stopped.provider).title, 'Your new cards are waiting.', '/add/progress', 'See the cards');
  if (failed.length) return door('trouble', failed, failed.length === 1 ? '1 new word needs a look' : `${failed.length} new words need a look`, `No card was made for ${failed.length === 1 ? 'it' : 'them'} yet.`, '/add/check', failed.length === 1 ? 'Fix it' : 'Fix them');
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
