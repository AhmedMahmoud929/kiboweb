import type { CardData } from '../contract';
import { ask, parseWith } from './ask';
import type { Ai } from './deps';
import { scenesDrawnSystem, tag } from './prompts';
import { Scenes } from './schemas';

/** The emoji for each situation of a few cards in one call: by card, then by situation. A card that was not answered in full is missing. */
export async function describeScenes(ai: Ai, cards: Pick<CardData, 'situations'>[]): Promise<Map<number, string[][]>> {
  const moments = cards.flatMap((c, card) => c.situations.map((s) => ({ card, text: s.ask.target })));
  const text = tag('moments', moments.map((m, i) => `${i + 1}. ${m.text}`).join('\n'));
  const { result } = await ask(ai, { job: 'photo', system: scenesDrawnSystem, content: [{ type: 'text', text }], toolName: 'draw_scenes', schema: Scenes, maxTokens: 3000 }, (data) => parseWith(Scenes, data));
  const byNumber = new Map(result.ok ? result.value.moments.map((m) => [m.number, m.emoji]) : []);
  const found = new Map<number, string[][]>();
  cards.forEach((_, card) => {
    const emoji = moments.flatMap((m, i) => (m.card === card ? [byNumber.get(i + 1)] : [])).filter((e) => e !== undefined);
    if (emoji.length === cards[card]?.situations.length) found.set(card, emoji);
  });
  return found;
}
