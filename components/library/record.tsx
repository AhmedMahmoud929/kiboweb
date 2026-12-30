'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count, dayLabel } from '@/lib/client/format';
import { OWNED, type EpisodeRecord, type TakenWord } from '@/lib/contract';
import { SERIES_INFO } from '@/lib/core/series';
import { SOURCE_INFO } from '@/lib/core/sources';
import type { Learning } from '@/lib/languages';
import { Fresh, Own } from '../common';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { useShell } from '../shell';
import { FactBadge } from '../words/fact-badge';
import { STRENGTH_NAMES, StrengthBar } from '../words/strength';
import { Mark } from './marks';
import { Shot } from './shot';
import { questionsOf, Trail } from './trail';

/** What the learner did with one episode: not what it is about, but what was taken from it. */
export function Record({ record: { episode, words, textId, reading, structures, said, lines, stars } }: { record: EpisodeRecord }) {
  const router = useRouter();
  const { toast } = useShell();
  const [asking, setAsking] = useState(false);
  const { id, name, source, series, state, watchedAt, score, took } = episode;
  const { learning } = SOURCE_INFO[source];
  const again = () => router.refresh();
  const find = () => {
    setAsking(true);
    api<{ id: string }>('POST', `library/${id}`, { do: 'structures' }).then(({ id: at }) => router.push(`/structures/${at}`), (e: unknown) => { setAsking(false); toast(messageOf(e)); });
  };
  const open = <Link className={buttonVariants({ variant: 'secondary' })} href={`/episode/${id}`} prefetch={false}><Icon name="play" />Open the episode</Link>;
  return (
    <main className="wrap library recorded">
      <Fresh />
      <Link className={buttonVariants({ variant: 'ghost', className: 'to-back' })} href="/library/yours"><Icon name="left" />Your episodes</Link>
      <header>
        <Shot episode={episode} />
        <div>
          <h1 lang={learning}>{name}</h1>
          <p className="sm muted mt-1">{series ? SERIES_INFO[series].name : SOURCE_INFO[source].name}{watchedAt !== null && `, finished ${dayLabel(watchedAt).replace('Today', 'today')}`}</p>
          <div className="mt-4">{open}</div>
        </div>
      </header>
      <Trail episode={episode} links />

      <div className="parts-of">
        <section id="finished"><h2>Watching</h2><p>{state === 'watched' ? 'You finished this episode.' : state === 'started' ? 'You began it and didn’t reach the end.' : 'You haven’t opened it yet.'}</p><Mark id={id} what="finished" on={state === 'watched'} onChange={again} /></section>
        <section id="questions"><h2>Questions</h2><p>{score ? `You had ${score.right} of ${score.of} right the last time.` : 'You haven’t answered its questions.'}</p><Link className={buttonVariants({ variant: score ? 'ghost' : 'default', className: 'to-ask' })} href={questionsOf(id)} prefetch={false}>{score ? 'Answer them again' : 'Answer the questions'}</Link></section>
        <section id="shadowing"><h2>Shadowing</h2><p>{said > 0 ? `You said ${said} of ${count(lines, 'sentence')} after the speaker.` : took?.shadowed === 'done' ? 'You marked it as shadowed.' : 'You haven’t shadowed it here. If you did it before or somewhere else, mark it.'}</p><Mark id={id} what="shadowed" on={took?.shadowed === 'done'} onChange={again} /></section>
      </div>

      <section id="words">
        <h2>Words you added {words.length > 0 && <span className="num muted">{words.length}</span>}</h2>
        {words.length ? <ul className="rows">{words.map((w) => <li key={w.id}><Word word={w} learning={learning} /></li>)}</ul>
          : <p className="muted">None yet. Tap a word in the episode’s text to add it, and it will be kept here too.</p>}
      </section>

      <section id="structures">
        <div className="with-more"><h2>Structures {structures.length > 0 && <span className="num muted">{structures.length}</span>}</h2>{textId && structures.length > 0 && <Link className={buttonVariants({ variant: 'ghost' })} href={`/structures/${textId}`}>Open them<Icon name="right" /></Link>}</div>
        {structures.length ? (
          <ul className="rows">{structures.map((s) => (
            <li key={s.id} className="taken">
              <div><b lang={learning}><Frame term={s.frame} /></b><p className="sm muted" lang={learning}>{s.line.replaceAll('*', '')}</p></div>
              {s.right >= OWNED ? <Badge className="is-new"><Icon name="check" />Yours</Badge> : s.cardId ? <Badge className="is-new"><Icon name="cards" />In your reviews</Badge> : <Badge>{s.right ? 'Begun' : 'Not practised yet'}</Badge>}
            </li>
          ))}</ul>
        ) : reading ? <p className="muted" role="status">They are being looked for now. <Link href={`/structures/${textId}`}>See how far it is</Link></p>
          : textId ? <p className="muted">None are left from it. <Link href={`/structures/${textId}`}>Open its text</Link></p>
          : <div className="grid justify-items-start gap-3"><p className="muted">You haven’t taken any from it.</p>{lines > 0 && <Button type="button" variant="secondary" aria-busy={asking} disabled={asking} onClick={find}><Icon name="blocks" />Find its structures</Button>}</div>}
      </section>

      {stars.length > 0 && (
        <section id="starred"><h2>Sentences you starred <span className="num muted">{stars.length}</span></h2><ul className="rows">{stars.map((s, i) => <li key={i} className="taken"><p lang={learning}>{s}</p></li>)}</ul></section>
      )}
    </main>
  );
}

function Word({ word: { id, term, meaning, native, status, strength, facts }, learning }: { word: TakenWord; learning: Learning }) {
  const inside = (
    <>
      <span className="tags"><b lang={learning}>{term}</b>{facts && <FactBadge by="type" value={facts.type} />}</span>
      {meaning ? <Own still native={native} as="span">{meaning}</Own> : <span />}
      {status === 'active' ? <span className="grasp"><StrengthBar is={strength} bare /><span>{STRENGTH_NAMES[strength]}</span></span> : <Badge className="is-due"><Icon name="clock" />{status === 'draft' ? 'Waits for your check' : 'Being made'}</Badge>}
    </>
  );
  return <Link className="taken" href={status === 'active' ? `/words/${id}` : status === 'draft' ? '/add/check' : '/add/progress'} prefetch={false}>{inside}</Link>;
}
