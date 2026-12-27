'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/client/api';
import { hasKeyboard } from '@/lib/client/use-keys';
import { ASK_MEMORY, MAX_QUESTION, type CardData, type CheckResult, type ProviderId, type QueueItem, type Tutored } from '@/lib/contract';
import type { Reason } from '@/lib/core/errors';
import { explainsItself } from '@/lib/languages';
import { problemOf } from '@/lib/providers';
import { Hear, Key, Own, Trouble } from '../common';
import { Icon } from '../icon';
import { Sentence } from '../sentence';

type Turn = { by: 'me'; text: string } | ({ by: 'tutor' } & Tutored);
interface Chat { turns: Turn[]; state: 'idle' | 'waiting' | { failed: Reason | undefined }; draft: string }
const EMPTY: Chat = { turns: [], state: 'idle', draft: '' };

/** The chats of this session, one for each card in each of its situations: a card that comes back in another situation starts clean, so that the old chat doesn't give its word away. An answer that is on its way arrives also when the panel is closed. */
export function useQuestions(item: QueueItem, moment: { over: boolean; answer: string; result: CheckResult | null }, /** A card that is answered again has its word hidden again. */ tries = 0) {
  const [chats, setChats] = useState<ReadonlyMap<string, Chat>>(new Map());
  const stop = useRef<AbortController | null>(null);
  useEffect(() => {
    const control = new AbortController();
    stop.current = control;
    return () => control.abort();
  }, []);
  const card = `${item.id}:${item.situation}:${tries}`;
  const chat = chats.get(card) ?? EMPTY;
  const change = (part: Partial<Chat>) => setChats((all) => new Map(all).set(card, { ...(all.get(card) ?? EMPTY), ...part }));

  const send = async (turns: Turn[]) => {
    const last = turns.at(-1);
    if (last?.by !== 'me') return;
    const signal = stop.current?.signal;
    change({ turns, state: 'waiting' });
    const before = turns.slice(0, -1).slice(-ASK_MEMORY).map((t) => (t.by === 'me' ? t : { by: t.by, text: [t.reply, ...t.examples.map((e) => e.text)].join('\n').slice(0, 2000) }));
    try {
      const told = await api<Tutored>('POST', 'ask', { cardId: item.id, situation: item.situation, hidden: item.hidden, ...moment, before, question: last.text }, signal);
      change({ turns: [...turns, { by: 'tutor', ...told }], state: 'idle' });
    } catch (error) {
      if (!signal?.aborted) change({ state: { failed: error instanceof ApiError ? error.reason : undefined } });
    }
  };
  return {
    card, chat,
    write: (draft: string) => change({ draft }),
    /** `text` is a suggested question; without it, what was typed is sent. */
    ask(text?: string) {
      const question = (text ?? chat.draft).trim();
      if (!question || chat.state === 'waiting') return;
      if (text === undefined) change({ draft: '' });
      // A question that failed is replaced by the new one.
      void send([...(chat.turns.at(-1)?.by === 'me' ? chat.turns.slice(0, -1) : chat.turns), { by: 'me', text: question }]);
    },
    again: () => void send(chat.turns),
  };
}

/** What can be asked with one click, by where the learner is on the card. */
const ideas = (over: boolean, hidden: boolean, fixed: boolean): string[] => {
  if (over) return ['Is this word natural in this situation?', ...(fixed ? ['Why was my sentence corrected?'] : []), 'What is the difference between it and similar words?', 'Give me more examples.'];
  if (hidden) return ['Explain the situation to me.', 'Give me a small clue, without the word.'];
  return ['Explain the situation to me.', 'Is this word natural in this situation?', 'When do people use this word?'];
};

/** A chat about the card, beside it. */
export function Ask({ questions, card, over, hidden, fixed, provider, onClose }: { questions: ReturnType<typeof useQuestions>; card: CardData; over: boolean; hidden: boolean; fixed: boolean; provider: ProviderId; onClose: () => void }) {
  const { chat, write, ask, again } = questions;
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const newest = useRef<HTMLLIElement>(null);
  const waiting = chat.state === 'waiting';
  const problem = typeof chat.state === 'object' ? problemOf(chat.state.failed, provider) : null;
  const count = chat.turns.length;

  // Only as it opens: a new card puts the cursor in its answer.
  useEffect(() => { if (hasKeyboard()) field.current?.focus(); }, []);
  // A long answer is read from its start.
  useEffect(() => {
    const [box, last] = [log.current, newest.current];
    if (box && last) box.scrollTo({ top: last.offsetTop - box.offsetTop - 12 });
  }, [count, chat.state]);

  /** The keys of the review don't work in here: a digit is not a grade. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (document.querySelector('[data-layer]')) return;
    if (event.code === 'KeyK' && (event.ctrlKey || event.metaKey)) return;
    event.stopPropagation();
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onClose();
  };
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    ask();
  };
  const choose = (idea: string) => { ask(idea); if (hasKeyboard()) field.current?.focus(); };

  return (
    <aside className="asker" aria-label="Ask about this card" onKeyDown={onKeyDown}>
      <header>
        <h2>Ask about this card</h2>
        <Button type="button" variant="ghost" aria-label="Close" onClick={onClose}><Icon name="x" /><Key>Esc</Key></Button>
      </header>
      <div className="asker-log" ref={log} role="log" aria-label="Questions and answers" aria-busy={waiting}>
        {!count && (
          <div className="asker-ideas">
            <p className="muted">{over ? 'Ask anything about the word, the situation or your sentence, in any language.' : 'Ask in any language. It won’t give the answer away before you try.'}</p>
            {ideas(over, hidden, fixed).map((idea) => <Button key={idea} type="button" variant="secondary" onClick={() => choose(idea)}>{idea}</Button>)}
          </div>
        )}
        <ol>
          {chat.turns.map((turn, i) => (
            <li key={i} className={turn.by} ref={i === count - 1 ? newest : null}>
              {turn.by === 'me' ? <><span className="sr">You</span><p dir="auto">{turn.text}</p></> : (
                <>
                  {turn.reply.split(/\n+/).map((line, n) => <Own key={n} native={card.native}>{line}</Own>)}
                  {turn.examples.length > 0 && (
                    <ul>
                      {turn.examples.map((e) => (
                        <li key={e.text}>
                          <div><p><Sentence bare={!explainsItself(card)} text={e.text} learning={card.learning} /></p>{e.meaning && !explainsItself(card) && <Own native={card.native} className="muted sm">{e.meaning}</Own>}</div>
                          <Hear text={e.text.replaceAll('*', '')} learning={card.learning} />
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          ))}
          {waiting && <li className="tutor"><p className="dots" role="status"><span className="sr">Thinking</span><i /><i /><i /></p></li>}
        </ol>
        {problem && <><Trouble title={problem.title} fix={problem.fix} /><Button type="button" variant="secondary" onClick={again}><Icon name="retry" />Try again</Button></>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); ask(); }}>
        <textarea ref={field} aria-label="Your question" dir="auto" rows={1} maxLength={MAX_QUESTION} placeholder="Type your question" value={chat.draft} onChange={(event) => write(event.target.value)} onKeyDown={onEnter} />
        <Button type="submit" size="icon" aria-label="Send" disabled={waiting || !chat.draft.trim()}><Icon name="right" /></Button>
      </form>
    </aside>
  );
}
