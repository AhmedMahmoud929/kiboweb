'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import { useKeys } from '@/lib/client/use-keys';
import { watchLink } from '@/lib/client/youtube';
import { CEFR, OWNED, type Cefr, type Moment, type StructureRow, type TextState } from '@/lib/contract';
import { frameText, markFrame } from '@/lib/core/frame';
import { flowing, locate } from '@/lib/core/locate';
import { picturesOf } from '@/lib/core/pictures';
import { nextUp } from '@/lib/core/practice';
import { problemOf } from '@/lib/providers';
import { Gap, Hear, Key, Modal, own, Trouble } from '../common';
import { Frame } from '../frame';
import { Icon } from '../icon';
import { Sentence } from '../sentence';
import { useShell } from '../shell';
import { StructureTags } from '../words/worth';
import { LessonBody } from './lesson';
import { MomentPlayer } from './moment';
import { Place } from './place';

const POLL_MS = 1500;

const compared = (text: Cefr, mine: Cefr) => {
  const steps = CEFR.indexOf(text) - CEFR.indexOf(mine);
  return steps === 0 ? 'your level' : Math.abs(steps) === 1 ? `one level ${steps > 0 ? 'above' : 'below'} yours` : `${Math.abs(steps)} levels ${steps > 0 ? 'above' : 'below'} yours`;
};
/** Marks as text, for a line that is itself a button. */
const Marked = ({ text }: { text: string }) => text.split('*').map((part, i) => (i % 2 ? <span key={i} className="mark in">{part}</span> : part));

/** One text: its sentences worth learning, one list to start from. */
export function TextPage({ initial, level, show }: { initial: TextState; level: Cefr; show: string | null }) {
  const router = useRouter();
  const { toast, learning } = useShell();
  const [state, setState] = useState(initial);
  const [open, setOpen] = useState<string | null>(show);
  const [dialog, setDialog] = useState<'text' | 'delete' | null>(null);
  const { text, structures, moments, busy, looking: pictures, stopped } = state;
  const path = `texts/${text.id}`;

  const refresh = useCallback(() => void api<TextState>('GET', path).then(setState, () => {}), [path]);
  const waiting = busy || pictures;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, refresh]);
  // Says so when looking again found nothing.
  const [before, setBefore] = useState<number | null>(null);
  useEffect(() => {
    if (before === null || text.status !== 'ready') return;
    if (structures.length === before) toast('Nothing more worth learning in this text.');
    setBefore(null);
  }, [before, text.status, structures.length, toast]);

  const act = (what: 'read' | 'retry') => api<TextState>('POST', path, { do: what }).then(setState, (e: unknown) => toast(messageOf(e)));
  const move = (id: string, what: 'remove' | 'restore') => api('POST', 'structures', { do: what, id }).then(refresh, (e: unknown) => toast(messageOf(e)));
  const remove = (s: StructureRow) => { setOpen(null); void move(s.id, 'remove').then(() => toast(`“${frameText(s.frame)}” removed`, { label: 'Undo', run: () => void move(s.id, 'restore') })); };
  const add = (id: string) => void api('POST', 'structures', { do: 'add', ids: [id] }).then(() => { toast('Added to your reviews.'); refresh(); }, (e: unknown) => toast(messageOf(e)));
  const deleteText = () => api('DELETE', path).then(() => { router.push('/structures'); toast('Text deleted'); }, (e: unknown) => { setDialog(null); toast(messageOf(e)); });

  const reading = text.status === 'waiting' || text.status === 'reading';
  const ready = structures.filter((s) => s.lesson);
  const [next] = nextUp(ready);
  const owned = structures.filter((s) => s.right >= OWNED).length;
  const failed = structures.filter((s) => s.status === 'failed').length;
  const left = structures.some((s) => s.status === 'waiting' || s.status === 'writing');
  const problem = stopped && problemOf(stopped.reason, stopped.provider);
  /** Nothing can be started yet. */
  const early = !ready.length && !stopped && (reading || left);
  const current = structures.find((s) => s.id === open);
  const begin = next && `/practice?text=${text.id}`;
  useKeys({ Enter: begin ? () => router.push(begin) : null });
  const place = !structures.length ? '' : owned ? `${owned} of ${structures.length} yours` : `${structures.length} to learn`;
  const meta = [place, text.level && `${text.level} text, ${compared(text.level, level)}`, !early && reading ? 'looking for more' : ''].filter(Boolean).join(', ');

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="ghost">More<Icon name="down" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setDialog('text')}><Icon name="reading" />Read the full text</DropdownMenuItem>
        {text.video && <DropdownMenuItem asChild><a href={watchLink(text.video)} target="_blank" rel="noreferrer"><Icon name="play" />Open the video</a></DropdownMenuItem>}
        {text.status === 'ready' && !busy && !stopped && <DropdownMenuItem onSelect={() => void act('read').then(() => setBefore(structures.length))}><Icon name="search" />Find more in it</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => setDialog('delete')}><Icon name="trash" />Delete this text</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    // A list to choose from: what it opens is studied.
    <main className="wrap structures of-text" data-not-study="">
      <div className="head"><Link className={buttonVariants({ variant: 'ghost', className: '-ml-3.5' })} href="/structures"><Icon name="left" />Structures</Link>{menu}</div>
      {early ? <Finding state={state} /> : (
        <Place pictures={picturesOf(next?.lesson ?? ready[0]?.lesson ?? null, text.video, 'video')}>
          <section className="hero">
            <div><h1 lang={learning}>{text.title}</h1><p role="status">{meta}</p></div>
            {begin ? <Link className={buttonVariants({ variant: 'secondary', size: 'lg' })} href={begin}>{ready.length === 1 && left ? 'Start the first one' : 'Start'}<Key>Enter</Key></Link>
              : ready.length > 0 && !left && <p className="all"><Icon name="check" />You can say all of them</p>}
          </section>
        </Place>
      )}
      {problem && <div className="mt-6 grid gap-3"><Trouble {...problem} /><div><Button type="button" onClick={() => act('retry')}><Icon name="retry" />Try again</Button></div></div>}
      {text.status === 'failed' && <div className="mt-6 grid gap-3"><Trouble title="This text wasn’t read." fix="The AI answered, but its reply couldn’t be used. Try again, or choose a stronger model in Settings." /><div><Button type="button" onClick={() => act('read')}><Icon name="retry" />Try again</Button></div></div>}
      {text.known.length > 0 && !early && <p className="note mt-6"><Icon name="check" /><span>You already have {text.known.map((k, i) => <span key={k}>{i > 0 && ', '}<span lang={learning}>“{frameText(k)}”</span></span>)}.</span></p>}
      {text.status === 'ready' && !structures.length && <div className="empty"><h2>No new structures here</h2><p className="muted">This text has none worth learning now. A longer talk or an interview usually has more.</p><Link className={buttonVariants()} href="/structures/new">Try another text</Link></div>}
      {!early && structures.length > 0 && (
        <ul className="rows picks">
          {structures.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setOpen(s.id)}>
                <span><span lang={text.learning} dir="ltr"><Marked text={s.line} /></span>
                  {s.lesson ? <><span className="own muted" {...own(s.lesson.card.native)}>{s.lesson.card.short.native}</span><StructureTags cefr={s.lesson.cefr} worth={s.lesson.worth} /></>
                    : s.status === 'failed' ? <span className="sm err">Its explanation couldn’t be written</span> : stopped ? <span className="sm muted">Waiting for the AI</span> : <span role="status"><span className="sr">Writing its explanation</span><Gap w={180} h={16} mt={8} /></span>}
                </span>
                {s.right >= OWNED ? <span className="got"><Icon name="check" /><span className="sr">You can say it</span></span> : <Icon name="right" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed > 0 && !stopped && <Button type="button" variant="secondary" className="mt-5" onClick={() => act('retry')}><Icon name="retry" />Write {failed === 1 ? 'the missing one' : `the ${failed} missing ones`} again</Button>}
      {current && !dialog && <Detail structure={current} moment={moments[current.id]} onAdd={() => add(current.id)} onRemove={() => remove(current)} onClose={() => setOpen(null)} />}
      {dialog === 'text' && <Modal study wide title={<span lang={learning}>{text.title}</span>} onClose={() => setDialog(null)}><Source text={text} structures={structures} onOpen={(id) => { setDialog(null); setOpen(id); }} /></Modal>}
      {dialog === 'delete' && (
        <Modal alert title="Delete this text?" onClose={() => setDialog(null)}>
          <p className="muted mt-2">Its structures and your practice go with it. The ones in your reviews stay there.</p>
          <div className="acts"><Button type="button" variant="secondary" data-first="" onClick={() => setDialog(null)}>Keep it</Button><Button type="button" variant="destructive" onClick={deleteText}>Delete text</Button></div>
        </Modal>
      )}
    </main>
  );
}

/** While nothing can be started: the text, in which the found sentences turn yellow. */
function Finding({ state: { text, structures } }: { state: TextState }) {
  const found = structures.length;
  return (
    <div className="finding">
      <h1>{found ? `${count(found, 'sentence')} worth learning` : 'Finding structures'}</h1>
      <p className="live-of muted" role="status"><span className="spin" aria-hidden="true" />{found ? 'Preparing the first one. You can start in a moment.' : 'This usually takes under a minute. You can leave this page.'}</p>
      <Source text={text} structures={structures} />
    </div>
  );
}

function Detail({ structure: { id, frame, lesson, line, best, cardId, status, right }, moment, onAdd, onRemove, onClose }: { structure: StructureRow; moment: Moment | undefined; onAdd: () => void; onRemove: () => void; onClose: () => void }) {
  return (
    <Modal study wide title={<span className="frame"><Frame term={frame} /></span>} onClose={onClose}>
      <div className="detail">
        <p className="its-line"><Sentence text={line} /><Hear text={line.replaceAll('*', '')} /></p>
        {moment && <MomentPlayer moment={moment} />}
        {best && <p className="mine"><span className="sm">You said</span><Sentence text={best} /></p>}
        {lesson ? <LessonBody lesson={lesson} /> : <p className="muted mt-4">{status === 'failed' ? 'Its explanation couldn’t be written.' : 'Its explanation is being written.'}</p>}
        <div className="acts">
          <Button type="button" variant="ghost" onClick={onRemove}><Icon name="trash" />Remove</Button>
          {lesson && (cardId ? <Link className={buttonVariants({ variant: 'ghost' })} href={`/words/${cardId}`}><Icon name="check" />In your reviews</Link> : <Button type="button" variant="ghost" onClick={onAdd}><Icon name="plus" />Add to reviews</Button>)}
          {lesson && <Link className={buttonVariants()} href={`/practice?one=${id}`} data-first="">{right >= OWNED ? 'Practise it again' : 'Practise this one'}</Link>}
        </div>
      </div>
    </Modal>
  );
}

/** The whole text with its sentences marked. With `onOpen` they lead to their structure. */
function Source({ text, structures, onOpen }: { text: TextState['text']; structures: StructureRow[]; onOpen?: (id: string) => void }) {
  const shown = useMemo(() => flowing(text.text), [text.text]);
  const places = useMemo(() => locate(shown, structures.map(({ id, line }) => ({ id, line }))), [shown, structures]);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const { id, from, to } of places) {
    const { frame } = structures.find((s) => s.id === id) ?? {};
    const sentence = shown.slice(from, to);
    parts.push(shown.slice(at, from), onOpen ? <a key={id} href={`?show=${id}`} onClick={(e) => { e.preventDefault(); onOpen(id); }}><Marked text={(frame && markFrame(sentence, frame, text.learning)) ?? sentence} /></a> : <mark key={id}>{sentence}</mark>);
    at = to;
  }
  return <div className="src" lang={text.learning} dir="ltr">{parts}{shown.slice(at)}</div>;
}
