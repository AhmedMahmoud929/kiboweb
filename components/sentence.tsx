'use client';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api } from '@/lib/client/api';
import type { Learning, Native } from '@/lib/languages';
import { Icon } from './icon';
import { useShell } from './shell';
import { Own, useMedia } from './common';

const WORD = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/u;

/** Text in the learned language whose words can be tapped for their meaning, with a button that translates all of it. `*word*` is highlighted. The words are one Tab stop. `bare` leaves the button out: for single words. */
export function Sentence({ text, learning: given, bare }: { text: string; learning?: Learning; bare?: boolean }) {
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
  const translated = !bare && String(shell.native) !== learning;
  /** The last word keeps its full stop and the button on its own line. */
  const ending = (part: string) => {
    const all = part.split(WORD);
    const cut = Math.max(0, all.length - 2);
    return <>{pieces(all.slice(0, cut))}<span className="whitespace-nowrap">{pieces(all.slice(cut), cut)}<Translation sentence={plain} /></span></>;
  };
  return (
    <span lang={learning} dir="ltr" className="sentence" onKeyDown={move}>
      {parts.map((part, i) => (i % 2 ? <span key={i} className="mark in">{words(part)}</span> : <Fragment key={i}>{translated && i === parts.length - 1 ? ending(part) : words(part)}</Fragment>))}
      {open && <WordPopover word={open.word} sentence={plain} element={open.element} onClose={() => setOpen(null)} />}
    </span>
  );
}

/** The translation of a sentence, asked for when it is opened and not before. */
function Translation({ sentence }: { sentence: string }) {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<{ meaning: string; native: Native } | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const known = typeof said === 'object';
  useEffect(() => {
    if (!open || known) return;
    const stop = new AbortController();
    setSaid('loading');
    api<{ meaning: string; native: Native }>('POST', 'translate', { sentence: sentence.trim().slice(0, 600) }, stop.signal).then(setSaid, () => !stop.signal.aborted && setSaid('failed'));
    return () => stop.abort();
  }, [open, known, sentence, attempt]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><button type="button" className="translate" aria-label="Translate this sentence"><Icon name="translate" /></button></PopoverTrigger>
      <PopoverContent aria-label="Translation" sideOffset={8} className="translation" onKeyDown={(e) => e.stopPropagation()}>
        {said === 'loading' ? <><span role="status" className="sr">Translating</span><span className="sk" style={{ width: '100%', height: 20 }} /><span className="sk mt-2" style={{ width: '60%', height: 20 }} /></>
          : said === 'failed' ? <><p className="sm" role="status">The translation didn’t load.</p><Button type="button" variant="secondary" className="mt-3" onClick={() => setAttempt(attempt + 1)}><Icon name="retry" />Try again</Button></>
          : <Own native={said.native}>{said.meaning}</Own>}
      </PopoverContent>
    </Popover>
  );
}

interface Found { term: string; meaning: string; native: Native; state: 'new' | 'saved' | 'waiting'; id: string | null }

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
  const { say, refreshBatch, learning } = useShell();
  const [found, setFound] = useState<Found | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    api<Found>('POST', 'lookup', { word, sentence }, stop.signal).then(setFound, () => !stop.signal.aborted && setFound('failed'));
    return () => stop.abort();
  }, [word, sentence, attempt]);

  const data = typeof found === 'object' ? found : null;
  const add = async () => {
    if (!data) return;
    const ok = await api('POST', 'words', { word: data.term, context: sentence.slice(0, 200) }).then(() => true, () => false);
    setFound(ok ? { ...data, state: 'waiting' } : 'failed');
    refreshBatch();
  };
  const shown = data?.term ?? word;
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
          <Own native={data.native} className="text-xl">{data.meaning}</Own>
          {data.state === 'new' && <Button type="button" className="mt-4" onClick={add}><Icon name="plus" />Add to my words</Button>}
          {data.state === 'saved' && <Link className={buttonVariants({ variant: 'secondary', className: 'mt-4' })} href={`/words/${data.id}`}>Open the word page</Link>}
          {data.state === 'waiting' && <p className="sm muted mt-1.5" role="status">Making the card. It will wait on Today for your check.</p>}
        </>
      )}
    </>
  );
}
