'use client';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api } from '@/lib/client/api';
import type { CardData, Situation, WordFacts, Worth } from '@/lib/contract';
import { isFrame } from '@/lib/core/frame';
import { headword } from '@/lib/core/term';
import { explainsItself, NATIVE_INFO, tongueOf, type Learning, type Native, type Tongues } from '@/lib/languages';
import { Icon, type IconName } from './icon';
import { useShell } from './shell';
import { Mixed, Own, useMedia } from './common';
import { FactBadge, TypeBadge } from './words/fact-badge';

const WORD = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/u;

/** Text in the learned language whose words can be tapped for their meaning, with a button that translates all of it. `*word*` is highlighted. The words are one Tab stop. `bare` leaves the button out: for single words. `explains`: it is an explanation in the learned language, so the button gives the learner's own; `known` is that text when a card has it, and `whole` what to translate when this is only its end. */
export function Sentence({ text, learning: given, bare, explains, known, whole }: { text: string; learning?: Learning; bare?: boolean; explains?: boolean; known?: string | undefined; whole?: string }) {
  const shell = useShell();
  const learning = given ?? shell.learning;
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState<{ word: string; element: HTMLElement } | null>(null);
  const plain = text.replaceAll('*', '');
  let index = -1;

  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const words = [...event.currentTarget.querySelectorAll<HTMLElement>('.tap')];
    const next = words[words.indexOf(event.target as HTMLElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };
  const words = (part: string) => pieces(part.split(WORD));
  const pieces = (all: string[], from = 0): ReactNode => all.map((t, i) => {
    const key = from + i;
    if (key % 2 === 0) return <Fragment key={key}>{t}</Fragment>;
    const at = ++index;
    return (
      // Not a button: a line could then break between it and its full stop.
      <span key={key} role="button" className="tap" tabIndex={at === current ? 0 : -1} aria-expanded={open?.element.dataset.at === String(at) || undefined} data-at={at}
        onFocus={() => setCurrent(at)} onClick={(event) => setOpen({ word: t, element: event.currentTarget })}
        onKeyDown={(event) => { if (event.key !== 'Enter' && event.key !== ' ') return; event.preventDefault(); setOpen({ word: t, element: event.currentTarget }); }}>{t}</span>
    );
  });
  const parts = text.split('*');
  const translated = !bare;
  /** The last word keeps its full stop and the button on its own line. */
  const ending = (part: string) => {
    const all = part.split(WORD);
    const cut = Math.max(0, all.length - 2);
    return <>{pieces(all.slice(0, cut))}<span className="whitespace-nowrap">{pieces(all.slice(cut), cut)}<Translation sentence={whole ?? plain} explains={explains ?? false} known={known} /></span></>;
  };
  return (
    <span lang={learning} dir="ltr" className="sentence" onKeyDown={move}>
      {parts.map((part, i) => (i % 2 ? <span key={i} className="mark in">{words(part)}</span> : <Fragment key={i}>{translated && i === parts.length - 1 ? ending(part) : words(part)}</Fragment>))}
      {open && <WordPopover word={open.word} sentence={plain} element={open.element} onClose={() => setOpen(null)} />}
    </span>
  );
}

interface Meaning { meaning: string; native: Native }

/** Something the AI is asked for once it is wanted, and not before. */
function useAsked(wanted: boolean, ask: (signal: AbortSignal) => Promise<Meaning>, known: Meaning | null = null) {
  const [said, setSaid] = useState<Meaning | 'loading' | 'failed'>(known ?? 'loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(ask);
  useEffect(() => { latest.current = ask; });
  const have = typeof said === 'object';
  useEffect(() => {
    if (!wanted || have) return;
    const stop = new AbortController();
    setSaid('loading');
    latest.current(stop.signal).then(setSaid, () => !stop.signal.aborted && setSaid('failed'));
    return () => stop.abort();
  }, [wanted, have, attempt]);
  return { said, again: () => setAttempt((n) => n + 1) };
}

function Answer({ said, again }: ReturnType<typeof useAsked>) {
  if (said === 'loading') return <><span role="status" className="sr">Loading</span><span className="sk" style={{ width: '100%', height: 20 }} /><span className="sk mt-2" style={{ width: '60%', height: 20 }} /></>;
  if (said === 'failed') return <><p className="sm" role="status">It didn’t load.</p><Button type="button" variant="secondary" className="mt-3" onClick={again}><Icon name="retry" />Try again</Button></>;
  return <Own still native={said.native}>{said.meaning}</Own>;
}

/** The learner's own language, one click below an explanation in the learned one. */
function InOwn({ ask }: { ask: (signal: AbortSignal) => Promise<Meaning> }) {
  const { home } = useShell();
  const [open, setOpen] = useState(false);
  const asked = useAsked(open, ask);
  if (!open) return <Button type="button" variant="ghost" className="-ml-3.5 mt-1" onClick={() => setOpen(true)}><Icon name="translate" />In {NATIVE_INFO[home].name}</Button>;
  return <div className="in-own"><Answer {...asked} /></div>;
}

/** What a sentence means. When the learned language explains itself, that is the same in easier words, with the learner's own language below it. */
function Translation({ sentence, explains, known }: { sentence: string; explains: boolean; known: string | undefined }) {
  const { native, learning, home } = useShell();
  const [open, setOpen] = useState(false);
  const itself = explainsItself({ learning, native });
  const ask = (own: boolean) => (signal: AbortSignal) => api<Meaning>('POST', 'translate', { sentence: sentence.trim().slice(0, 600), own }, signal);
  const asked = useAsked(open, ask(explains), known ? { meaning: known, native: home } : null);
  const easier = itself && !explains;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><button type="button" className="translate" aria-label={easier ? 'Say it in easier words' : 'Translate this sentence'}><Icon name="translate" /></button></PopoverTrigger>
      <PopoverContent aria-label={easier ? 'In easier words' : 'Translation'} sideOffset={8} className="translation" onKeyDown={(e) => e.stopPropagation()}>
        <Answer {...asked} />
        {easier && typeof asked.said === 'object' && <InOwn ask={ask(true)} />}
      </PopoverContent>
    </Popover>
  );
}

/** An explanation. In the learned language its words can be tapped too, and the learner's own language is one click away. */
export function Told({ text, card, known }: { text: string; card: Tongues; known?: string | undefined }) {
  return explainsItself(card) && tongueOf(text, card) === card.learning ? <Sentence explains text={text} learning={card.learning} known={known} /> : <Mixed text={text} card={card} />;
}

/** The moment of a situation, and what to do in it. */
export function Moment({ situation: { ask, task }, data }: { situation: Situation; data: Pick<CardData, 'learning' | 'native' | 'situations' | 'home'> }) {
  const whole = `${ask.native} ${task}`;
  if (!explainsItself(data) || tongueOf(whole, data) !== data.learning) return <>{ask.native} <b>{task}</b></>;
  const known = data.home?.situations[data.situations.findIndex((s) => s.ask.native === ask.native)];
  return <><Sentence bare text={ask.native} learning={data.learning} /> <b><Sentence explains text={task} learning={data.learning} known={known} whole={whole} /></b></>;
}

/** Helper words with what they mean. A card from before has that only in the learner's own language: there a tap explains the word. */
export const HelpWords = ({ situation, data }: { situation: Situation; data: Tongues }) => (
  <div className="pairs">
    {situation.words.map((w) => <span key={w.target}><Sentence bare text={w.target} learning={data.learning} />{(!explainsItself(data) || tongueOf(w.native, data) === data.learning) && <span className="muted"><Own as="span" still native={data.native}>{w.native}</Own></span>}</span>)}
  </div>
);

interface Found { term: string; meaning: string; native: Native; state: 'new' | 'saved' | 'waiting'; id: string | null; pos?: string | null; cefr?: string | null; topic?: string | null; facts?: WordFacts | null; worth?: (Worth & { have: boolean }) | null }

/** The same type, level and topic labels as on a saved word. A lookup can carry them too. */
function WordTags({ term, pos, cefr, topic, facts }: { term: string; pos?: string | null; cefr?: string | null; topic?: string | null; facts?: WordFacts | null }) {
  const type = facts?.type ?? pos;
  const level = facts?.cefr ?? cefr;
  const about = facts?.topic ?? topic;
  if (isFrame(term) || (!type && !level && !about)) return null;
  return (
    <p className="tags mt-2">
      {type && <TypeBadge pos={type} />}
      {level && <FactBadge by="cefr" value={level} />}
      {about && <FactBadge by="topic" value={about} />}
    </p>
  );
}

const VERDICTS: Record<Worth['verdict'], [IconName, string]> = { learn: ['check', 'Worth learning'], understand: ['show', 'Just understand it'], skip: ['x', 'Not worth learning'] };

/** Whether to learn a new word at all, why, and what people say instead. */
function WorthIt({ worth: { verdict, why, instead, have }, native, learning }: { worth: Worth & { have: boolean }; native: Native; learning: Learning }) {
  const [icon, label] = VERDICTS[verdict];
  return (
    <div className={`worth is-${verdict}`}>
      <b><Icon name={icon} />{label}</b>
      <Own still native={native}>{why}</Own>
      {instead && <p>People say <b lang={learning}>{instead}</b>{have && ', which you already have'}</p>}
    </div>
  );
}

function WordPopover({ word, sentence, element, onClose }: { word: string; sentence: string; element: HTMLElement; onClose: () => void }) {
  const phone = useMedia('(max-width: 760px)');
  const anchor = useRef(element);
  const focusBack = (event: Event) => { event.preventDefault(); element.focus(); };
  const body = <WordBody word={word} sentence={sentence} />;
  if (phone)
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent onCloseAutoFocus={focusBack}><DialogTitle className="sr">{word}</DialogTitle>{body}</DialogContent>
      </Dialog>
    );
  return (
    <Popover open onOpenChange={(o) => !o && onClose()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent aria-label={word} sideOffset={10} onCloseAutoFocus={focusBack}>{body}</PopoverContent>
    </Popover>
  );
}

function WordBody({ word, sentence }: { word: string; sentence: string }) {
  const { say, refreshBatch, learning, native } = useShell();
  const itself = explainsItself({ learning, native });
  const [found, setFound] = useState<Found | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    api<Found>('POST', 'lookup', { word, sentence }, stop.signal).then(setFound, () => !stop.signal.aborted && setFound('failed'));
    return () => stop.abort();
  }, [word, sentence, attempt]);

  const data = typeof found === 'object' ? found : null;
  const worth = data?.state === 'new' ? data.worth : null;
  const instead = worth && !worth.have ? worth.instead : null;
  const [other, setOther] = useState(false);
  const add = async (replaced?: string) => {
    if (!data) return;
    // The other word takes the place of the tapped one, so that the sentence still tells which meaning is wanted.
    const ok = await api('POST', 'words', replaced ? { word: replaced, context: sentence.replace(word, replaced).slice(0, 200) } : { word: data.term, context: sentence.slice(0, 200) }).then(() => true, () => false);
    setOther(!!replaced);
    setFound(ok ? { ...data, state: 'waiting' } : 'failed');
    refreshBatch();
  };
  const shown = data ? headword(data.term, data.facts?.type ?? data.pos, learning) : word;
  return (
    <>
      <div className="flex items-center justify-between">
        <b className="text-2xl font-medium" lang={learning}>{shown}</b>
        <Button type="button" variant="ghost" size="icon" aria-label={`Hear ${shown}`} onClick={() => say(shown)}><Icon name="sound" /></Button>
      </div>
      {found === 'loading' && <><span role="status" className="sr">Looking it up</span><span className="sk mt-3.5" style={{ width: '70%', height: 20 }} /><span className="sk mt-5.5" style={{ width: '100%', height: 44 }} /></>}
      {found === 'failed' && (
        <>
          <p className="sm mt-1.5" role="status">The meaning didn’t load. You can still hear the word.</p>
          <Button type="button" variant="secondary" className="mt-4" onClick={() => { setFound('loading'); setAttempt(attempt + 1); }}><Icon name="retry" />Try again</Button>
        </>
      )}
      {data && (
        <>
          <WordTags term={data.term} pos={data.pos} cefr={data.cefr} topic={data.topic} facts={data.facts} />
          <Own still native={data.native} className={!isFrame(data.term) && (data.facts || data.pos || data.cefr || data.topic) ? 'text-xl mt-2' : 'text-xl'}>{data.meaning}</Own>
          {itself && <InOwn ask={(signal) => api<Meaning>('POST', 'lookup', { word, sentence, own: true }, signal)} />}
          {worth && <WorthIt worth={worth} native={data.native} learning={learning} />}
          {data.state === 'new' && (
            <div className="mt-4 flex flex-wrap gap-2">
              {instead && <Button type="button" onClick={() => add(instead)}><Icon name="plus" />Add “{instead}”</Button>}
              <Button type="button" variant={worth && worth.verdict !== 'learn' ? 'secondary' : 'default'} onClick={() => add()}>{worth && worth.verdict !== 'learn' ? 'Add it anyway' : <><Icon name="plus" />Add to my words</>}</Button>
            </div>
          )}
          {data.state === 'saved' && <Link className={buttonVariants({ variant: 'secondary', className: 'mt-4' })} href={`/words/${data.id}`}>Open the word page</Link>}
          {data.state === 'waiting' && <p className="sm muted mt-1.5" role="status">Making the card{other && data.worth?.instead ? ` for “${data.worth.instead}”` : ''}. It will wait on Today for your check.</p>}
        </>
      )}
    </>
  );
}
