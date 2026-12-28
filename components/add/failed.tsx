'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import { MAX_TERM, type Batch, type BatchCard } from '@/lib/contract';
import { count } from '@/lib/client/format';
import { LEARNING_INFO } from '@/lib/languages';
import { Icon } from '../icon';
import { useShell } from '../shell';

export const nameOf = (c: BatchCard) => c.data?.term ?? c.input;

/** Changes a card that is being made, and shows what came of it. */
export function useAct() {
  const { setBatch, toast } = useShell();
  return (body: object) => api<Batch>('POST', 'batch', body).then(setBatch, (e: unknown) => toast(messageOf(e)));
}

export function useRemove() {
  const { batch, setBatch, refreshBatch, toast } = useShell();
  const act = useAct();
  return async (card: BatchCard) => {
    await api('DELETE', `cards/${card.id}`).catch(() => {});
    setBatch({ ...batch, cards: batch.cards.filter((c) => c.id !== card.id) });
    toast(`“${nameOf(card)}” removed`, {
      label: 'Undo',
      run: () => void (card.data ? act({ do: 'restore', id: card.id, data: card.data }) : api('POST', 'words', { word: card.input }).then(refreshBatch, (e: unknown) => toast(messageOf(e)))),
    });
  };
}

/** Words that were taken away are made again by Undo. */
export function useBringBack() {
  const { refreshBatch, toast } = useShell();
  return (said: string, words: string[]) => toast(said, { label: 'Undo', run: () => void api('POST', 'words', { text: words.join('\n') }).then(refreshBatch, (e: unknown) => toast(messageOf(e))) });
}

const MANY = 3;
/** Clears a long list of words that failed, in one go. */
export function RemoveAll({ cards, alone }: { cards: BatchCard[]; alone?: boolean }) {
  const { refreshBatch } = useShell();
  const bringBack = useBringBack();
  if (cards.length < MANY) return null;
  const all = async () => {
    await Promise.allSettled(cards.map((c) => api('DELETE', `cards/${c.id}`)));
    refreshBatch();
    bringBack(`${count(cards.length, 'word')} removed`, cards.map((c) => c.input));
  };
  return <div className="find mt-4"><span>{!alone && `${count(cards.length, 'word')} need a look.`}</span><Button type="button" variant="ghost" onClick={all}><Icon name="trash" />Remove all</Button></div>;
}

/** A word whose card was not made: why, and every way to go on from here. */
export function Failed({ card }: { card: BatchCard }) {
  const act = useAct();
  const remove = useRemove();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState(card.input);
  const [busy, setBusy] = useState(false);
  const retry = async (change: { text?: string; sure?: boolean } = {}) => {
    if (busy) return;
    setBusy(true);
    await act({ do: 'retry', id: card.id, ...change });
    setBusy(false);
  };
  const missing = card.error === 'not_found';
  const suggestion = missing && !card.owned ? card.detail : null;
  const have = Boolean(card.owned) || card.error === 'duplicate';
  const why = have ? <>You already have “{card.owned ? <Link className="link" href={`/words/${card.owned}`}>{card.detail}</Link> : card.detail}”.</>
    : missing ? (card.detail ? `Did you mean “${card.detail}”?` : `Not found in ${LEARNING_INFO[card.learning].name}.`)
    : 'The card wasn’t made. The AI’s reply couldn’t be read.';
  return (
    <>
      <div>
        <h2 lang={card.learning}>{card.input}</h2>
        <p className={card.error === 'unavailable' ? 'sm err' : 'sm muted'}>{why}</p>
        {typing && (
          <form className="quick mt-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void retry({ text: text.trim() }); }}>
            <label className="sr" htmlFor={`again-${card.id}`}>The word</label>
            <Input id={`again-${card.id}`} lang={card.learning} maxLength={MAX_TERM} autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
            <Button variant="secondary" disabled={busy || !text.trim()}>Make the card</Button>
          </form>
        )}
      </div>
      {have ? <div className="btns"><Button type="button" variant="secondary" onClick={() => remove(card)}>Remove from list</Button></div> : (missing || card.error === 'unavailable') && (
        <div className="btns">
          {/* The AI suggested it, so it is not asked about it again. */}
          {suggestion && <Button type="button" variant="secondary" disabled={busy} onClick={() => retry({ text: suggestion, sure: true })}>Use “{suggestion}”</Button>}
          {card.error === 'unavailable' && <Button type="button" variant="secondary" disabled={busy} onClick={() => retry()}><Icon name="retry" />Try again</Button>}
          {missing && <Button type="button" variant="secondary" disabled={busy} title="Make the card for this word as you wrote it" onClick={() => retry({ sure: true })}>Make it anyway</Button>}
        </div>
      )}
      <div className="signs">
        {(missing || card.error === 'duplicate') && !typing && <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${card.input}`} onClick={() => setTyping(true)}><Icon name="edit" /></Button>}
        {!have && <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${card.input}`} onClick={() => remove(card)}><Icon name="trash" /></Button>}
      </div>
    </>
  );
}
