import type { CardData, Situation } from '../contract';
import { LEARNING_INFO, type Learning, type Native } from '../languages';
import { isFrame, revealsFrame } from './frame';
import { splitTask } from './mark';
import { revealsTerm } from './words';

const MAX_TASK = 80;
const told = (situation: Situation, text: string, learning: Learning): Situation => {
  const split = splitTask(text);
  return split && split.task.length <= MAX_TASK ? { ...situation, ask: { ...situation.ask, native: split.ask }, task: split.task } : { ...situation, ask: { ...situation.ask, native: text }, task: LEARNING_INFO[learning].say };
};

/**
 * A card in the language that explains now. Every card has its meaning and its moments in the learned language too,
 * so one from before can be read in it without being written anew. Its first words stay in `home`, for the way back.
 */
export function explainedCard(card: CardData, native: Native): CardData {
  const { learning, term, short, meaning, situations, home } = card;
  if (card.native === native) return card;
  if (native === learning) {
    const tells = (text: string) => (isFrame(term) ? revealsFrame : revealsTerm)(text, term, learning);
    // As a hint it must not say the word itself.
    const brief = [short.target, meaning.target].find((text) => !tells(text)) ?? card.gloss;
    return {
      ...card, native,
      home: { native: card.native, short: short.native, meaning: meaning.native, situations: situations.map((s) => `${s.ask.native} ${s.task}`) },
      short: { ...short, native: brief }, meaning: { ...meaning, native: meaning.target },
      situations: situations.map((s) => told(s, s.ask.target, learning)),
    };
  }
  if (home?.native !== native) return card;
  return {
    ...card, native, home: null,
    short: { ...short, native: home.short }, meaning: { ...meaning, native: home.meaning },
    // Moments written since are only in the learned language.
    situations: situations.map((s, i) => { const text = home.situations[i]; return text ? told(s, text, learning) : s; }),
  };
}
