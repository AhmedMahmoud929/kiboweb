'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { StoryToday } from '@/lib/contract';
import { FEWEST_WORDS } from '@/lib/core/taste';
import { LEARNING_INFO } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Modal } from '../common';
import { Icon } from '../icon';
import { Door } from '../today/door';
import { useShell } from '../shell';
import { Confetti } from './confetti';
import { Book, GENRE_NAMES, GenreBadge, Scenery } from './genres';

const LOOK_MS = 2500;
const AT = { tone: 'story', icon: 'reading', label: 'Story' } as const;
const Books = () => <div className="books-row" aria-hidden="true"><Book genre="mystery" /><Book genre="funny" /><Book genre="scifi" /></div>;

/** The story of the day, on Today and above the shelf. It is written when someone first looks at it. */
export function TodayStory({ initial, choose, quiet }: { initial: StoryToday; /** Something else is being celebrated now. */ quiet?: boolean; /** Offers another story instead of this one. */ choose?: boolean }) {
  const { toast, learning } = useShell();
  const router = useRouter();
  const [now, setNow] = useState(initial);
  const { state, story, stopped } = now;
  const [dropping, setDropping] = useState(false);
  useEffect(() => setNow(initial), [initial]);
  const ask = (action: object) => api<StoryToday>('POST', 'stories', action).then(setNow, (e: unknown) => toast(messageOf(e)));
  const due = state === 'idle' && !stopped;
  const asked = useRef(false);
  useEffect(() => {
    if (!due || asked.current) return;
    asked.current = true;
    void ask({ do: 'write' });
  });
  useEffect(() => {
    if (state !== 'writing' && !story?.drawing) return;
    const timer = setInterval(() => void api<StoryToday>('GET', 'stories').then(setNow, () => {}), LOOK_MS);
    return () => clearInterval(timer);
  }, [state, story?.drawing]);

  if (state === 'off') return null;
  if (state === 'found')
    return (
      <>
        <Door {...AT} art={<Books />} title="Your own stories are open" action={<Link className={buttonVariants({ variant: 'secondary' })} href="/stories/setup">Choose what you like</Link>}>A short one every day, with your own words in it.</Door>
        {!now.seen && !quiet && <Unlocked onClose={() => void ask({ do: 'seen' })} onStart={() => { void ask({ do: 'seen' }); router.push('/stories/setup'); }} />}
      </>
    );
  if (state === 'few') return choose ? <div className="ready"><p>Review at least {FEWEST_WORDS} {LEARNING_INFO[learning].name} words, and stories are written with them.</p></div> : null;
  if (stopped) {
    const { title, fix } = problemOf(stopped.reason, stopped.provider);
    if (!choose) return <Door {...AT} tone="trouble" art={<Books />} title="Today’s story wasn’t written" action={<Button type="button" variant="secondary" onClick={() => ask({ do: 'write' })}><Icon name="retry" />Try again</Button>}>{title} {fix.replaceAll('`', '')}</Door>;
    return <div className="ready" role="status"><p><strong className="font-medium">Today’s story wasn’t written.</strong> {title} {fix.replaceAll('`', '')}</p><Button type="button" variant="secondary" onClick={() => ask({ do: 'write' })}><Icon name="retry" />Try again</Button></div>;
  }
  if (!story && !choose) return <Door {...AT} art={<span className="spin" />} title="Writing your story" action={null}>It takes a minute or two. You can go on with your reviews.</Door>;
  if (!story)
    return <div className="ready storyrow" role="status"><span className="book mini blank-book"><span className="spin" /></span><p><strong className="font-medium">Writing your story</strong><br /><span className="muted">It takes a minute or two. You can go on with your reviews.</span></p></div>;
  const { chapter, more } = story;
  const place = story.total > 1 ? `Chapter ${chapter.number} of ${story.total}` : '';
  if (!choose) {
    const all = <Link className={buttonVariants({ variant: 'ghost' })} href="/stories">All stories</Link>;
    if (state === 'read') return <Door {...AT} art={<Scenery genre={story.genre} cover={story.cover} />} title="Today’s story is read" action={<><Button type="button" variant="secondary" onClick={() => ask({ do: 'write', sooner: true })}>{more ? `Read chapter ${chapter.number + 1} now` : 'One more now'}</Button>{all}</>}>{more ? <>Chapter {chapter.number + 1} of “<span lang={learning}>{story.title}</span>” comes tomorrow.</> : 'A new one comes tomorrow.'}</Door>;
    return <Door {...AT} label={GENRE_NAMES[story.genre]} art={<Scenery genre={story.genre} cover={story.cover} />} title={story.title} lang={learning} action={<><Link className={buttonVariants({ variant: 'secondary' })} href={`/story/${chapter.id}`}>{chapter.number > 1 ? 'Read on' : 'Read'}</Link>{all}</>}>{place && `${place}. `}<span lang={learning}>{chapter.teaser}</span></Door>;
  }
  if (state === 'read')
    return (
      <div className="ready storyrow">
        <Book genre={story.genre} cover={story.cover} />
        <p><strong className="font-medium">Today’s story is read</strong><br /><span className="muted">{more ? <>Chapter {chapter.number + 1} of “<span lang={learning}>{story.title}</span>” comes tomorrow.</> : 'A new one comes tomorrow.'}</span></p>
        <div className="acts-of">
          <Button type="button" variant="secondary" onClick={() => ask({ do: 'write', sooner: true })}>{more ? `Read chapter ${chapter.number + 1} now` : 'One more now'}</Button>
        </div>
      </div>
    );
  return (
    <section className="ready storyrow big">
      <Book genre={story.genre} cover={story.cover} />
      <div>
        <h2 lang={learning}>{story.title}</h2>
        <p lang={learning}>{chapter.teaser}</p>
        <p className="sm muted num tags"><GenreBadge genre={story.genre} />{[place, `about ${count(chapter.minutes, 'minute')}`].filter(Boolean).join(', ')}</p>
      </div>
      <div className="acts-of">
        <Link className={buttonVariants()} href={`/story/${chapter.id}`}>{chapter.number > 1 ? 'Read on' : 'Read'}</Link>
        <Button type="button" variant="ghost" onClick={() => (chapter.number > 1 ? setDropping(true) : void ask({ do: 'another' }))}>{chapter.number > 1 ? 'Drop this story' : 'Another story'}</Button>
      </div>
      {dropping && (
        <Modal alert title={<>Drop “<span lang={learning}>{story.title}</span>”?</>} onClose={() => setDropping(false)}>
          <p className="muted mt-2">You won’t get its next chapters. A new story begins instead.</p>
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={() => setDropping(false)}>Keep it</Button><Button type="button" variant="destructive" onClick={() => { setDropping(false); void ask({ do: 'another' }); }}>Drop it</Button></div>
        </Modal>
      )}
    </section>
  );
}

function Unlocked({ onClose, onStart }: { onClose: () => void; onStart: () => void }) {
  return (
    <>
      <Confetti />
      <Modal title="You unlocked stories" onClose={onClose}>
        <Books />
        <p>You know enough words now for a story of your own. Every day you get a short one, written with the words you are learning and the ones you got wrong.</p>
        <p className="mt-3">First, say what you like to read.</p>
        <div className="acts"><Button type="button" variant="ghost" onClick={onClose}>Later</Button><Button type="button" data-first="" onClick={onStart}>Choose</Button></div>
      </Modal>
    </>
  );
}
