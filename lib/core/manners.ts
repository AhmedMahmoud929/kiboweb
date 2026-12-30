// How the people in a scene talk. Without it every partner sounds like the same friendly voice.
import type { TalkScene, TalkTurn } from '../contract';
import { tokens } from './words';

export interface Manner {
  /** Shown to the learner beside the name. */
  label: string;
  /** Tells the AI how this person speaks and reacts. */
  how: string;
  /** Lines this person could say anywhere, for their sound and not for their content. */
  like: [string, string];
  /** Says things back in surprise now and then. Nobody else does. */
  echoes?: true;
  /** How fast they speak beside the speed the learner chose. */
  pace: number;
}

export const MANNERS: Record<string, Manner> = {
  precise: { label: 'Calm and precise', pace: 0.97, like: ['Your contract runs until the 30th, so we have twelve days.', 'I can do that. I need two things from you first.'],
    how: 'Composed, complete sentences. Gives exact dates, amounts and conditions, and names the next step. Never gets louder, also when the other one does.' },
  blunt: { label: 'Blunt, few words', pace: 1.05, like: ['No. Not this month.', 'Fine. Friday, then.'],
    how: 'Three to twelve words, often not a full sentence. Says no first, and gives the reason only when pushed. No softening, no small talk, and still not rude.' },
  chatty: { label: 'Warm and chatty', pace: 1.03, like: ['My sister had the very same thing, you know, and it took her a year.', 'Anyway, where was I. The keys.'],
    how: 'Friendly and a bit scattered. Drops in a small story about family or last week, uses “you know” and “anyway”, and comes back to the point late.' },
  dry: { label: 'Dry sense of humour', pace: 0.95, like: ['Well, the good news is that the roof is still there.', 'I have seen worse. Once.'],
    how: 'Understates everything with a straight face. Never laughs, never explains a joke, never uses an exclamation mark. Under the irony they do want to solve it.' },
  hurried: { label: 'In a hurry', pace: 1.12, like: ['Right, two minutes, then I have to run.', 'Skip that part, just tell me the price.'],
    how: 'Is doing something else at the same time and mentions the clock. Cuts to the point, offers two quick options, and gets impatient with long explanations.' },
  formal: { label: 'Formal and careful', pace: 0.96, like: ['I’m afraid our policy is quite clear on that.', 'I would need to have that in writing.'],
    how: 'Polite set phrases: “I’m afraid”, “I’d be happy to, however”. Hides behind rules and procedures, promises nothing, and shows the way round the rule only to someone who asks well.' },
  sceptic: { label: 'Hard to convince', pace: 1, like: ['That doesn’t add up. The door was locked at nine.', 'All right, I’ll give you that much.'],
    how: 'Wants proof and says exactly which part they don’t believe. Never angry. Gives in a small step at a time, and only on the point that was really explained.' },
  nervous: { label: 'Nervous', pace: 1.05, like: ['I just, I really don’t want this to go wrong again.', 'Maybe we wait. No, sorry, you decide.'],
    how: 'Begins a sentence and starts again, hedges, takes things back, and names what could go wrong. Calms down when the other one is clear and kind.' },
  proud: { label: 'Proud and sure', pace: 1, like: ['I’ve run this place for twenty years, believe me.', 'Which is what I was going to suggest anyway.'],
    how: 'Speaks from long experience and doesn’t like being told what to do. Presents every opinion as a fact. Accepts an idea once it can look like their own.' },
  easygoing: { label: 'Easygoing', pace: 0.94, like: ['Sure, whatever works. We’ll figure it out.', 'Some time next week, probably.'],
    how: 'Relaxed and quick to agree on small things, but vague about the one that matters: no date, no amount, no name until they are pinned down.' },
  dealer: { label: 'Always making a deal', pace: 1.04, like: ['Tell you what: you take Saturday, and I pay for the taxi.', 'That’s one for you. Now one for me.'],
    how: 'Every yes has a price. Answers a request with an offer and a condition, enjoys the game, and respects someone who pushes back.' },
  hurt: { label: 'Quietly disappointed', pace: 0.92, like: ['It’s fine. I managed without you.', 'I waited until ten, that’s all.'],
    how: 'Short and quiet. Says that it’s fine when it isn’t, and leaves hints about what really hurt. Opens up only when someone names it or honestly apologises.' },
  expert: { label: 'Loves the details', pace: 1, like: ['It’s the pump, not the filter. People always blame the filter.', 'Strictly speaking, that’s two different forms.'],
    how: 'Knows how everything works and explains it, corrects a detail that is not quite right, and has to be brought back to the decision.' },
  lively: { label: 'Easily surprised', pace: 1.08, echoes: true, like: ['No way! And nobody told you?', 'Hang on, that was the same day!'],
    how: 'Shows every feeling at once, jumps to conclusions, and changes their mind just as fast. Now and then says something back in surprise, but never in two lines running.' },
};
const KEYS = Object.keys(MANNERS);

const seedOf = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** A scene from before people had a manner always gets the same one. */
export const mannerOf = ({ manner, title }: Pick<TalkScene, 'manner' | 'title'>): Manner => MANNERS[manner ?? ''] ?? MANNERS[KEYS[seedOf(title) % KEYS.length] ?? 'precise']!;

/** Manners to choose from for new scenes: a few more than are needed, and none that was just met. */
export function offerManners(count: number, recent: (string | undefined)[], random: () => number = Math.random): string[] {
  const met = recent.filter((k): k is string => !!k && k in MANNERS).slice(0, KEYS.length - count - 3);
  return KEYS.filter((k) => !met.includes(k)).map((k) => [random(), k] as const).sort(([a], [b]) => a - b).slice(0, count + 3).map(([, k]) => k);
}

/** Begins a question of its own, and not something said back. */
const ASKS = /^(?:(?:so|and|but|well|okay|ok|wait|sorry)[, ]+)*(?:what|why|how|who|whose|where|when|which|(?:do|does|did|is|are|was|were|can|could|will|would|should|have|has|had)(?:n['’]t)? (?:i|you|we|they|he|she|it|this|that|these|those|there|the|a|an|your|my|our|his|her|their)|any chance|shall)\b/i;
const partsOf = (line: string) => line.split(/(?<=[.?!…])\s+/);

/** Whether a line begins by saying the other one's words back as a question: “The last train? Then …”. */
export function echoes(line: string, heard: string): boolean {
  const [first = '', ...rest] = partsOf(line);
  if (!first.endsWith('?') || !rest.length || ASKS.test(first)) return false;
  const said = tokens(first);
  if (!said.length || said.length > 8) return false;
  const known = new Set(tokens(heard));
  return said.filter((w) => known.has(w)).length / said.length > 0.5;
}
/** The line without that, when enough is left to answer to. */
export function withoutEcho(line: string, heard: string): string {
  const rest = partsOf(line).slice(1).join(' ');
  return echoes(line, heard) && tokens(rest).length >= 3 ? rest : line;
}

/** Different things a line can do, in turn: left alone the AI answers every line in the same way. */
const BEATS = [
  'Bring in one concrete thing nobody has mentioned yet: a time, an amount, a name, something that happened.',
  'Say plainly what you want or what you will not accept, and why.',
  'Answer what was said and leave it there. The other one has to carry on.',
  'Show what you feel about it through what you say or decide, without naming the feeling.',
  'Suggest something of your own, with a condition.',
];
const firstWords = (line: string) => line.split(/\s+/).slice(0, 2).join(' ').replace(/[,.!?…]+$/, '');

/** What this line should be like, seen from the lines before it. */
export function cueOf(turns: TalkTurn[], manner: Manner, title: string): string {
  const theirs = turns.filter((t) => t.by === 'them').map((t) => t.text);
  const last = theirs.at(-1) ?? '';
  const heard = turns.filter((t) => t.by === 'me').at(-2)?.text ?? '';
  const begun = [...new Set(theirs.slice(-3).map(firstWords))].filter(Boolean);
  return [
    BEATS[(seedOf(title) + theirs.length) % BEATS.length],
    ...(/[?？]["”’']?$/.test(last.trim()) ? ['Your last line ended with a question, so this one does not ask anything.'] : []),
    ...(begun.length ? [`Your last lines began with ${begun.map((b) => `"${b}"`).join(', ')}: begin in another way.`] : []),
    ...(manner.echoes && !(heard && echoes(last, heard)) ? [] : ['Do not say any of their words back as a question.']),
  ].join('\n');
}
