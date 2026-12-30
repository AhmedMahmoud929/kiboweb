'use client';
import Link from 'next/link';
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api, apiInPieces, readyForWords } from '@/lib/client/api';
import { MAX_CONTEXT, MAX_TERM, type Around, type CardData, type Phrase, type Situation, type WordFacts, type Worth } from '@/lib/contract';
import { isFrame } from '@/lib/core/frame';
import { headword, near, normaliseInput } from '@/lib/core/term';
import { findTerms } from '@/lib/core/words';
import { explainsItself, NATIVE_INFO, tongueOf, type Learning, type Native, type Tongues } from '@/lib/languages';
import { Frame } from './frame';
import { Icon } from './icon';
import { useShell } from './shell';
import { FromEpisode } from './library/from';
import { SaidBefore } from './said-before';
import { Mixed, Own, useMedia } from './common';
import { FactBadge, TypeBadge } from './words/fact-badge';
import { WorthBadge, WorthWhy } from './words/worth';

const WORD = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/u;

/** Whether some of the text of `element` is inside `range`. */
function touches(range: Range, element: Element): boolean {
  const own = document.createRange();
  own.selectNodeContents(element);
  if (range.compareBoundaryPoints(Range.START_TO_START, own) > 0) own.setStart(range.startContainer, range.startOffset);
  if (range.compareBoundaryPoints(Range.END_TO_END, own) < 0) own.setEnd(range.endContainer, range.endOffset);
  return own.toString() !== '';
}
/** From the first to the last of these words, with what stands between them. */
function spanOf(words: Element[]): Range {
  const span = document.createRange();
  if (words[0]) span.setStartBefore(words[0]);
  if (words.length) span.setEndAfter(words[words.length - 1]!);
  return span;
}
/** Whether a click in a sentence asked for a meaning: on a word, on the translation, or at the end of selecting several words. */
export const asksMeaning = (target: EventTarget): boolean => !!((target as Element).closest('.tap, .translate') ?? (target as Element).closest('.sentence')?.querySelector('.picked'));

/** What was asked about: the words from `from` to `to`. Their elements are looked up when needed, because a word that turns purple gets a new one. */
interface Asked { word: string; from: number; to: number }

type Run = { text: string; kind: 'plain' | 'mark' | 'new' };
/** The text in runs that look the same: the marked word, the learner's new words, and the rest. The last is always plain. */
function runsOf(text: string, fresh: readonly string[], learning: Learning): Run[] {
  const places = findTerms(text.replaceAll('*', ''), fresh, learning);
  const runs: Run[] = [];
  let at = 0;
  text.split('*').forEach((part, i) => {
    const end = at + part.length;
    if (i % 2) runs.push({ text: part, kind: 'mark' });
    else {
      let from = at;
      for (const [start, stop] of places) {
        const [a, b] = [Math.max(start, from), Math.min(stop, end)];
        if (a >= b) continue;
        runs.push({ text: part.slice(from - at, a - at), kind: 'plain' }, { text: part.slice(a - at, b - at), kind: 'new' });
        from = b;
      }
      runs.push({ text: part.slice(from - at), kind: 'plain' });
    }
    at = end;
  });
  return runs;
}

/** Text in the learned language whose words can be tapped for their meaning, or several selected to get them as one, with a button that translates all of it. `*word*` is highlighted, and words the learner has just added are purple. The words are one Tab stop. `bare` leaves the button out: for single words. `explains`: it is an explanation in the learned language, so the button gives the learner's own; `known` is that text when a card has it, `whole` what to translate when this is only its end, and `within` the sentence this is a part of, for the meaning of its words. */
export function Sentence({ text, learning: given, bare, explains, known, whole, within }: { text: string; learning?: Learning; bare?: boolean; explains?: boolean; known?: string | undefined; whole?: string; within?: string }) {
  const shell = useShell();
  const learning = given ?? shell.learning;
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState<Asked | null>(null);
  /** Where Shift and the arrows started to select words, and how far they are. */
  const [held, setHeld] = useState<{ from: number; to: number } | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const plain = text.replaceAll('*', '');
  useEffect(readyForWords, []);
  let index = -1;

  const allWords = () => [...(root.current?.querySelectorAll<HTMLElement>('.tap') ?? [])];
  const show = (elements: HTMLElement[]) => {
    const [first, last] = [elements[0], elements.at(-1)];
    if (!first || !last) return;
    setCurrent(Number(first.dataset.at));
    setOpen({ word: spanOf(elements).toString().replace(/\s+/g, ' '), from: Number(first.dataset.at), to: Number(last.dataset.at) });
    setHeld(null);
  };
  /** The mouse can let go outside the sentence, so the page is listened to. */
  const select = () => {
    // Chromium selects nothing when the mouse goes down on something that takes the focus, so the words don't take it meanwhile.
    const before = allWords().map((word) => [word, word.getAttribute('tabindex')] as const);
    for (const [word] of before) word.removeAttribute('tabindex');
    const done = new AbortController();
    const ended = () => {
      for (const [word, was] of before) if (was !== null) word.setAttribute('tabindex', was);
      done.abort();
    };
    for (const kind of ['pointercancel', 'pointerdown', 'blur']) window.addEventListener(kind, ended, { signal: done.signal, capture: kind === 'pointerdown' });
    window.addEventListener('pointerup', () => { ended(); choose(); }, { signal: done.signal });
  };
  const choose = () => {
    const selection = getSelection();
    if (!root.current || !selection || selection.isCollapsed || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const around = range.commonAncestorContainer;
    const near = around instanceof Element ? [...around.querySelectorAll('.tap')] : [];
    // More than this sentence is selected to copy it.
    if (near.some((w) => !root.current?.contains(w) && touches(range, w))) return;
    const chosen = allWords().filter((w) => touches(range, w));
    if (!chosen.length) return;
    // Our own mark takes its place. A selection that stays also brings up the browser's own menu over the words.
    selection.removeAllRanges();
    show(chosen);
  };

  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const words = allWords();
    const at = words.indexOf(event.target as HTMLElement);
    const next = words[at + step];
    if (!next) return;
    event.preventDefault();
    if (at >= 0) setHeld(event.shiftKey ? { from: held?.from ?? at, to: at + step } : null);
    next.focus();
  };
  const words = (part: string) => pieces(part.split(WORD));
  const pieces = (all: string[], from = 0): ReactNode => all.map((t, i) => {
    const key = from + i;
    if (key % 2 === 0) return <Fragment key={key}>{t}</Fragment>;
    const at = ++index;
    const span = open ?? held;
    const picked = span && span.from !== span.to && at >= Math.min(span.from, span.to) && at <= Math.max(span.from, span.to);
    const ask = (element: HTMLElement) => show(held && picked ? allWords().slice(Math.min(held.from, held.to), Math.max(held.from, held.to) + 1) : [element]);
    return (
      // Not a button: a line could then break between it and its full stop.
      <span key={key} role="button" className={picked ? 'tap picked' : 'tap'} tabIndex={at === current ? 0 : -1} aria-expanded={open?.from === at || undefined} data-at={at}
        onFocus={() => setCurrent(at)} onClick={(event) => show([event.currentTarget])}
        onKeyDown={(event) => { if (event.key !== 'Enter' && event.key !== ' ') return; event.preventDefault(); ask(event.currentTarget); }}>{t}</span>
    );
  });
  const runs = useMemo(() => runsOf(text, learning === shell.learning ? shell.fresh : [], learning), [text, learning, shell.learning, shell.fresh]);
  const translated = !bare;
  /** The last word keeps its full stop and the button on its own line. */
  const ending = (part: string) => {
    const all = part.split(WORD);
    const cut = Math.max(0, all.length - 2);
    return <>{pieces(all.slice(0, cut))}<span className="whitespace-nowrap">{pieces(all.slice(cut), cut)}<Translation sentence={whole ?? plain} explains={explains ?? false} known={known} /></span></>;
  };
  return (
    <span lang={learning} dir="ltr" className="sentence" ref={root} onKeyDown={move} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(null); }} onPointerDown={(event) => event.pointerType === 'mouse' && event.button === 0 && select()} onPointerEnter={readyForWords}>
      {runs.map((run, i) => (run.kind !== 'plain' ? <span key={i} className={run.kind === 'mark' ? 'mark in' : 'just-added'}>{words(run.text)}</span> : <Fragment key={i}>{translated && i === runs.length - 1 ? ending(run.text) : words(run.text)}</Fragment>))}
      {open && <WordPopover word={open.word} sentence={within ?? plain} find={() => allWords().slice(open.from, open.to + 1)} onClose={() => setOpen(null)} />}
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

interface Found { term: string; meaning: string; native: Native; state: 'new' | 'saved' | 'waiting'; id: string | null; pos?: string | null; cefr?: string | null; topic?: string | null; facts?: WordFacts | null; worth?: (Worth & { have: boolean }) | null; /** The expression around the word, which can be a card too. */ phrase?: (Phrase & { have: boolean }) | null; /** The structure whose fixed words it belongs to, which is learned with a lesson. */ structure?: (Around & { have: boolean }) | null; /** The verdict is still being written. */ pending?: boolean }

/** The same type, level and topic labels as on a saved word. A lookup can carry them too. */
function WordTags({ term, pos, cefr, topic, facts, worth, pending }: { term: string; pos?: string | null; cefr?: string | null; topic?: string | null; facts?: WordFacts | null; worth?: Worth | null | undefined; /** The verdict is still being written. */ pending?: boolean | undefined }) {
  const type = facts?.type ?? pos;
  const level = facts?.cefr ?? cefr;
  const about = facts?.topic ?? topic;
  if (isFrame(term) || (!type && !level && !about && !worth)) return null;
  return (
    <p className="tags mt-2">
      {type && <TypeBadge pos={type} />}
      {level && <FactBadge by="cefr" value={level} />}
      {about && <FactBadge by="topic" value={about} />}
      {worth ? <WorthBadge verdict={worth.verdict} /> : pending && <span className="sk" style={{ width: 118, height: 24 }} />}
    </p>
  );
}

/** Less than this above and below the word, and its card opens in the middle of the window. */
const ROOM = 380;
/** Where the card has the most room. It is asked once: the card grows while its meaning comes in, and would stay in a corner that was large enough for its first line. */
function placeFor(words: HTMLElement[]): 'bottom' | 'top' | 'middle' {
  const { top, bottom } = spanOf(words).getBoundingClientRect();
  const [above, below] = [top, window.innerHeight - bottom];
  if (Math.max(above, below) < ROOM) return 'middle';
  return below >= 600 || below >= above ? 'bottom' : 'top';
}

function WordPopover({ word, sentence, find, onClose }: { word: string; sentence: string; find: () => HTMLElement[]; onClose: () => void }) {
  const phone = useMedia('(max-width: 760px)');
  const latest = useRef(find);
  useEffect(() => { latest.current = find; });
  const [place] = useState(() => placeFor(find()));
  const anchor = useRef({ getBoundingClientRect: () => spanOf(latest.current()).getBoundingClientRect() });
  const focusBack = (event: Event) => { event.preventDefault(); latest.current()[0]?.focus(); };
  const body = word.length > MAX_TERM ? <p>That is too long for one card. Select a shorter part.</p> : <WordBody word={word} sentence={sentence} />;
  if (phone || place === 'middle')
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="word-card" onCloseAutoFocus={focusBack}><DialogTitle className="sr">{word}</DialogTitle>{body}</DialogContent>
      </Dialog>
    );
  return (
    <Popover open onOpenChange={(o) => !o && onClose()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent aria-label={word} side={place} sideOffset={10} onCloseAutoFocus={focusBack}>{body}</PopoverContent>
    </Popover>
  );
}

function WordBody({ word, sentence }: { word: string; sentence: string }) {
  const { say, refreshBatch, fresh, learning, native } = useShell();
  const itself = explainsItself({ learning, native });
  const episode = useContext(FromEpisode);
  const before = useContext(SaidBefore);
  const [answer, setFound] = useState<Found | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    // A meaning that is there already stays when the rest fails.
    apiInPieces<Found>('lookup', { word, sentence, before }, stop.signal, setFound).then(setFound, () => !stop.signal.aborted && setFound((f) => (typeof f === 'object' ? { ...f, pending: false } : 'failed')));
    return () => stop.abort();
  }, [word, sentence, before, attempt]);

  const isAdded = (term: string) => fresh.some((one) => normaliseInput(one) === normaliseInput(term));
  // A word whose card is still being made has been added too.
  const found: typeof answer = typeof answer === 'object' && answer.state === 'new' && isAdded(answer.term) ? { ...answer, state: 'waiting' } : answer;
  const data = typeof found === 'object' ? found : null;
  const worth = data?.state === 'new' ? data.worth : null;
  const instead = worth && !worth.have ? worth.instead : null;
  const [other, setOther] = useState(false);
  const [met, setMet] = useState<{ at: 'adding' | 'failed' } | { at: 'there'; id: string } | null>(null);
  const [whole, setWhole] = useState<'adding' | 'waiting' | 'failed' | null>(null);
  const add = async (replaced?: string) => {
    if (!data) return;
    // The other word takes the place of the tapped one, so that the sentence still tells which meaning is wanted.
    const ok = await api('POST', 'words', replaced ? { word: replaced, context: near(sentence.replace(word, replaced), replaced, MAX_CONTEXT), episode } : { word: data.term, context: near(sentence, word, MAX_CONTEXT), episode }).then(() => true, () => false);
    setOther(!!replaced);
    setFound(ok ? { ...data, state: 'waiting' } : 'failed');
    refreshBatch();
  };
  const addPhrase = async (phrase: Phrase) => {
    setWhole('adding');
    setWhole(await api('POST', 'words', { word: phrase.term, context: near(sentence, word, MAX_CONTEXT), episode }).then(() => 'waiting' as const, () => 'failed' as const));
    refreshBatch();
  };
  const learn = async ({ frame, gloss }: Around) => {
    setMet({ at: 'adding' });
    setMet(await api<{ id: string }>('POST', 'structures', { do: 'meet', frame, gloss, line: near(sentence, word, 400) }).then(({ id }) => ({ at: 'there' as const, id }), () => ({ at: 'failed' as const })));
  };
  const structure = data?.structure;
  const phrase = data?.phrase;
  const shown = data ? headword(data.term, data.facts?.type ?? data.pos, learning) : word;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <b className={shown.length > 24 ? 'text-xl font-medium' : 'text-2xl font-medium'} lang={learning}>{shown}</b>
        <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={`Hear ${shown}`} onClick={() => say(shown)}><Icon name="sound" /></Button>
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
          <WordTags term={data.term} pos={data.pos} cefr={data.cefr} topic={data.topic} facts={data.facts} worth={worth} pending={data.pending && data.state === 'new'} />
          <Own still native={data.native} className={!isFrame(data.term) && (data.facts || data.pos || data.cefr || data.topic) ? 'text-xl mt-2' : 'text-xl'}>{data.meaning}</Own>
          {itself && <InOwn ask={(signal) => apiInPieces<Meaning>('lookup', { word, sentence, own: true }, signal)} />}
          {worth && <WorthWhy worth={worth} have={worth.have} native={data.native} learning={learning} />}
          {data.pending && data.state === 'new' && <><span role="status" className="sr">Checking whether it is worth learning</span><span className="sk mt-2" style={{ width: '85%', height: 20 }} /></>}
          {data.state === 'new' && !data.pending && (
            <div className="mt-4 flex flex-wrap gap-2">
              {instead && <Button type="button" onClick={() => add(instead)}><Icon name="plus" />Add “{instead}”</Button>}
              <Button type="button" variant={worth && worth.verdict !== 'learn' ? 'secondary' : 'default'} onClick={() => add()}>{worth && worth.verdict !== 'learn' ? 'Add it anyway' : <><Icon name="plus" />{/\s/.test(word) ? 'Add as one card' : 'Add to my words'}</>}</Button>
            </div>
          )}
          {data.pending && data.state !== 'new' && <p className="sm muted mt-1.5" role="status">Checking it in this sentence…</p>}
          {data.state === 'saved' && <Link className={buttonVariants({ variant: 'secondary', className: 'mt-4' })} href={`/words/${data.id}`}>Open the word page</Link>}
          {data.state === 'waiting' && <p className="sm muted mt-1.5" role="status">Making the card{other && data.worth?.instead ? ` for “${data.worth.instead}”` : ''}. It will wait on Today for your check.</p>}
          {phrase && (
            <div className="whole">
              <p className="sm muted">Here it is part of</p>
              <b lang={learning}>{phrase.term}</b>
              <Own still native={data.native}>{phrase.meaning}</Own>
              {phrase.have ? <p className="sm muted">You already have this one.</p>
                : whole === 'waiting' ? <p className="sm muted" role="status">Making one card for all of it. It will wait on Today for your check.</p>
                : <Button type="button" variant="secondary" disabled={whole === 'adding'} onClick={() => addPhrase(phrase)}><Icon name="plus" />Add all of it as one card</Button>}
              {whole === 'failed' && <p className="sm" role="status">It wasn’t added. Try again.</p>}
            </div>
          )}
          {structure && (
            <div className="whole">
              <p className="sm muted">The structure around it</p>
              <b lang={learning} dir="ltr"><Frame term={structure.frame} /></b>
              <Own still native={data.native}>{structure.meaning}</Own>
              {met?.at === 'there' ? <p className="sm muted" role="status">Its lesson is being written. <Link className="underline" href={`/structures/${met.id}`}>Open it in Structures</Link></p>
                : structure.have ? <p className="sm muted">You already have this one.</p>
                : <Button type="button" variant="secondary" disabled={met?.at === 'adding'} onClick={() => learn(structure)}><Icon name="blocks" />Learn this structure</Button>}
              {met?.at === 'failed' && <p className="sm" role="status">It wasn’t added. Try again.</p>}
            </div>
          )}
        </>
      )}
    </>
  );
}
