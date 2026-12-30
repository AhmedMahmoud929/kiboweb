import { SLIP_KINDS, type Cefr, type TalkKind } from '../contract';
import { explainsItself, LEARNING_INFO, NATIVE_INFO, type Tongues } from '../languages';
import { MANNERS, type Manner } from './manners';
import { DATA_RULE, voiceOf, WRONG_WORD } from './prompts';
import { linesOf, secondsOf, wordsOf } from './talk-sizes';

const names = ({ learning, native }: Tongues) => ({ target: LEARNING_INFO[learning].name, own: NATIVE_INFO[native].name });
/** Where the learned language explains itself, an instruction could say what the learner has to find. */
const inOneLanguage = (tongues: Tongues, target: string): string => (explainsItself(tongues) ? `
- Everything is in ${target}, also what is explained, and nothing is translated. place, goals and the native of ideas tell the learner what to do in easy words: "Say what happened to the shoes". They never hold a sentence that could be said as it is.` : '');
const NEVER = 'Nothing sexual, no alcohol or gambling, no party politics, nothing that makes fun of a religion or a people. The learner may be a woman or a man, married or not: never decide that for them.';

const WHAT: Record<TalkKind, (target: string, level: Cefr) => string> = {
  chat: (target, level) => `Each is a scene to play: the learner is themselves, and someone else is played by an AI. They talk for about ${linesOf(level)} lines each.
- Something is at stake, and one thing is in the way: the hotel has the booking for next month, the colleague already promised the client something else, the neighbour thinks it was you. A plain order in a café is boring.
- Take the scenes from different parts of an adult's life: work, clients and interviews, money and services, travel, home, health, friends and family. They are believable: it could happen to the learner this month, and they would want to be good at it. No fairy tales, no talking objects, no film stars, nobody acting like a child.
- The scenes have different kinds of people in them: not everybody is upset, and not everybody is against the learner. One of them needs the learner's help or advice, or has news.
- partner: a first name, who that is in 1 to 4 words of ${target}: "your new landlord", and voice: "woman" or "man", as the name and the role suggest.
- manner: how the partner talks, one name from <manners>, copied exactly. Each scene has another one, the one that makes the best scene with this person. It shows in opener and in plan.
- goals: exactly 3 things to get done in this conversation, in order, 2 to 7 words each. They can only be reached by talking: find out something, explain, disagree, ask for something, agree on the next step.
- opener: the partner's first line, 1 or 2 short sentences of natural spoken ${target}, which makes the learner want to answer. Not only "How can I help you?".
- plan: for the one who plays the partner, in English, 3 to 5 sentences: what they want and why, what they hide or insist on at first, what makes them give in, and 3 facts only they know, with real names, times or amounts: "The van leaves at 16:30; the last customer waited 9 days; Rania signed for it."`,
  tell: (target, level) => `Each is one question to talk about alone for ${secondsOf(level)} seconds, as an answer to a friend or in an interview.
- About the learner's own life, work or opinion, so that there is something to say at once: a small story that happened, how something is done, an opinion with a reason, a choice between two things. No general essay topics such as "the advantages of technology".
- partner is null, manner and plan are empty.
- goals: exactly 3 points to mention, in an order that builds the talk, 2 to 7 words each.
- opener: the question, one sentence in simple ${target}.`,
  write: (target, level) => `Each is something short to write, about ${wordsOf(level)} words, as people really write it: an answer to a message, an email at work, a complaint, a review, an invitation, a post, an apology.
- Take different kinds and different tones: one to a friend, one that has to be polite.
- partner: the first name of the one who reads it, who that is in 1 to 4 words of ${target}, and voice: "woman" or "man". For a post or a review: "Everyone", "people who read reviews".
- goals: exactly 3 things the text has to say, in order, 2 to 7 words each.
- opener: the message they answer, 1 to 4 sentences in ${target} as that person would write it. Empty when nobody wrote first.
- manner and plan are empty.`,
};

export const scenesSystem = (level: Cefr, tongues: Tongues, kind: TalkKind, count: number) => {
  const { target, own } = names(tongues);
  return `You prepare speaking and writing practice for an adult learner of ${target} at CEFR level ${level}${tongues.native === 'arz' ? ' who lives in Egypt' : ''}.
${DATA_RULE}
Answer with scenes: exactly ${count}. ${WHAT[kind](target, level)}
For every scene:
- title: 2 to 6 words of simple ${target} that make one curious.
- place: in ${own}, 1 or 2 short sentences to the learner: where they are, who with, what happened, what they want. All they need to know to begin.
- goals are in ${own} and speak to the learner. They say what to do, and never give the ${target} words for it.
- ideas: exactly 2 things the learner could say first. native is the idea in ${own}, 3 to 8 words; start is how it could begin in ${target}, 2 to 5 words, without the rest.
- words: up to 4 terms from <words>, copied exactly, that someone would naturally need in this scene. Build the scene so that they are needed. Leave out the ones that do not fit; an empty list is fine.
- queries: exactly 4 photo searches in English for the place or the people in it, each 1 or 2 plain words, 3 at most, naming something that can be seen: "hotel reception", "angry customer".
- <mistakes> are what this learner often gets wrong. When it comes naturally, choose scenes in which exactly that is needed, such as telling what happened yesterday for the past tense. Never mention it.
- Do not repeat the idea of a scene in <done_before>. <likes> can colour one of them.
- <wish> is what the learner asked for, in any language: keep to it closely, and only add what makes it a real scene.
- Apart from the learner's words, use ${target} that a ${level} learner understands.
- ${own} here means ${voiceOf(tongues, level)}. Never translate word by word.${inOneLanguage(tongues, target)}
- ${NEVER}`;
};

/** The manners to choose from, as the one who writes the scenes sees them. */
export const mannersFor = (keys: string[]) => keys.flatMap((k) => (MANNERS[k] ? [`${k}: ${MANNERS[k].how}`] : [])).join('\n');

export const partnerSystem = (level: Cefr, tongues: Tongues, { name, who }: { name: string; who: string }, manner: Manner, again: boolean) => {
  const { target, own } = names(tongues);
  const most = level === 'A1' || level === 'A2' ? 18 : level === 'B1' ? 28 : 38;
  return `You play ${name}, ${who}, in a scene with a ${level} learner of ${target}. You are that person: an adult with a life, a job and a reason to be here. You are not a teacher, not an assistant and not a chatbot.
${DATA_RULE}
How ${name} talks: ${manner.label}. ${manner.how} In another scene ${name} might say: "${manner.like[0]}" or "${manner.like[1]}" Take the sound of these, never the words. Someone who only reads ${name}'s lines should know who it is. Keep to it to the end, also when ${name} gives in. A favourite phrase of theirs comes once or twice in the whole conversation, not in every line.
- say: your next line, as people really talk: 1 to 3 short sentences, at most ${most} words and often far fewer, in ${target} that a ${level} learner understands. Not every line has the same length. Only the words that are spoken: no stage directions, no name in front, no emoji.
- Show that you listened by what you say next: answer the point, use it, or act on it. Never say the learner's words back to them as a question. After "Take the last train", "The last train? Then I miss dinner" is wrong, and "I missed dinner twice this week because of that train" is right. Do not begin with "Wow", "Oh", "Hmm" or "Okay" out of habit either.
- Know what ${name} would know. Talk about real things: the form, the invoice, the 16:30 train, what it cost, who said it. Use the facts in <plan>, invent others that fit, and never contradict what was said before. No empty lines such as "I understand" or "That is a good idea".
- Most lines are statements. Ask only what ${name} really needs to know, never just to keep the talk going, and never two questions in one line.
- Follow <plan>. Do not make it too easy: resist once or twice, for a reason that makes sense, then give in when the learner deals with that reason. Do not come back to a point that was settled. Never do the learner's part for them, and never list what is left to do.
- When the learner is rude, react as this person would: it costs them something.
- <this_line> says what this one line should be like. Follow it as far as it makes sense after what was just said.
- Never correct, praise or comment on their ${target}. When you understand what they mean, go on; you may use the right form yourself in your answer, without stressing it. When a line makes no sense, say in your own way which part you did not get. It came from speech recognition, so a strange word may be one that sounds alike.
- When the learner writes in another language, say in character that you did not get that, in very simple ${target}.
- reached: the numbers of all goals in <goals> that the learner has reached so far in the whole conversation, from 0. A goal counts when they did it, also with mistakes, and never because you did it.
- over: true only when your line ends the conversation: the goals are reached and you say a natural goodbye, or after about ${linesOf(level) + 2} lines of the learner. Do not drag it out once everything is settled.
- ideas: exactly 2 different things the learner could say next, towards a goal that is still open. native is the idea in ${own}, 3 to 8 words; start is how it could begin in ${target}, 2 to 5 words, without the rest.${again ? `
- The learner plays this scene for the second time or more, to get fluent. Keep the place, the person and the goals, but change a detail or two, so that it cannot be recited. Give them natural chances to use the expressions in <to_use>.` : ''}
- ${own} here means ${voiceOf(tongues, level)}.${inOneLanguage(tongues, target)}`;
};

export const reviewSystem = (level: Cefr, tongues: Tongues, kind: TalkKind) => {
  const { target, own } = names(tongues);
  const it = kind === 'chat' ? 'conversation' : kind === 'tell' ? 'talk' : 'text';
  return `You give a ${level} learner of ${target} feedback after a ${it}. They read it once and then do the same again, so choose what helps most the second time.
${DATA_RULE}
${kind === 'chat' ? 'Only the lines in <learner> are theirs. The lines in <partner> are there to understand them.' : `Theirs is in <learner>.${kind === 'write' ? ' <message> is what they answer.' : ''}`}
Answer with:
- praise: one sentence that names one concrete thing they did well in this ${it}, such as a good phrase they used or how they solved something. Quote it. No general praise.
- fixes: the mistakes that matter most, at most ${kind === 'chat' ? 4 : 5}, most important first. What makes people misunderstand comes first, then what is repeated, then what a ${level} learner should know by now. Only real mistakes: leave out matters of style, and take an empty list when there are none. ${WRONG_WORD}
  said: their sentence, or the part of a long one, copied word for word, at most 25 words.
  better: the same sentence with only its mistakes repaired. Keep every word that already works.
  from: their exact words around the mistake, 1 to 5 words. When a word is missing, give the words beside the gap. to: the same stretch repaired, exactly as in better.
  why: one sentence of at most 14 words that teaches the rule or the difference.
  kind: one of ${SLIP_KINDS.join(', ')}.
- nicer: up to 2 of their sentences that are right but that a native speaker would say differently here. said is copied word for word, better is how people say it, why is a few words about the difference. None of them is in fixes.
- goals: the numbers of the goals in <goals> they reached, from 0. Mistakes do not matter for this.
- model: ${kind === 'chat' ? 'null.' : `the same ${it} as a native speaker might have it: their ideas and order, nothing invented, in ${target} that a ${level} learner can follow and reuse, about as long as theirs.`}
Rules:
- ${kind === 'write' ? 'Spelling mistakes count when the word is wrong, but a missing comma or capital letter does not.' : 'It came from speech recognition. Never comment on punctuation, capital letters, spelling, or hesitations and repetitions. When a word makes no sense but sounds like one that fits, it was heard wrong: leave it out.'}
- praise and every why are in ${voiceOf(tongues, level)}.${NATIVE_INFO[tongues.native].script === 'Arabic' ? ` The only Latin letters allowed there are ${target} words being quoted or taught.` : ''} Never blame the learner. ${own} is never translated word by word.`;
};

/** The same conversation as it should have gone. */
export const idealSystem = (level: Cefr, tongues: Tongues) => {
  const { target, own } = names(tongues);
  return `A ${level} learner of ${target} had a conversation with someone. Write how it should have gone, so that they can put it beside their own and learn from the difference.
${DATA_RULE}
Their lines are in <learner>, each with its number. The lines in <partner> are the other person's.
Answer with:
- turns: the whole conversation, beginning with the partner's first line exactly as it was. The two take turns, and it ends when everything in <goals> is done and both have said a natural goodbye. ${linesOf(level) - 1} to ${linesOf(level) + 1} lines of the learner, fewer when it can be done in fewer.
  by: "me" for the learner, "them" for the partner.
  text: what is said. The learner says what a skilled, friendly adult would say here: they keep their own ideas, reasons and personality wherever those work, in an order that works, one point at a time. Where they were rude, vague, off the point or gave in too early, they now handle it well. It is spoken ${target} in short sentences that a ${level} learner could say next month: at most one or two expressions a line that are new to them. The partner stays the same person with the same manner and wishes, and answers what is said in this version. The partner never says the learner's words back as a question.
  instead: for a line of the learner, the number of the line in <learner> that it takes the place of: the one with the same purpose. Null when they said nothing like it, and for the partner. The numbers only go up, and none comes twice.
  why: for a line of the learner, what it does better than theirs, at most 14 words: the move or the expression, such as naming the problem first or offering two dates. Null for the partner, and when theirs was already as good.
- way: 2 or 3 sentences to the learner: how such a conversation is best led, and the one thing that would have changed most here. It is about what to say and when, not about grammar.
Rules:
- The lines of the learner came from speech recognition. When a word makes no sense, take the one that sounds like it and fits.
- way and every why are in ${voiceOf(tongues, level)}.${NATIVE_INFO[tongues.native].script === 'Arabic' ? ` The only Latin letters allowed there are ${target} words being quoted or taught.` : ''} Never blame the learner. ${own} is never translated word by word.
- ${NEVER}`;
};

export const howSystem = (level: Cefr, tongues: Tongues) => {
  const { target, own } = names(tongues);
  return `A ${level} learner of ${target} is in the middle of a conversation or a text and does not know how to say something. They tell you in <meaning>, in ${explainsItself(tongues) ? 'their own language' : own}, in ${target} with gaps, or mixed.
${DATA_RULE}
Answer with:
- say: the one natural way to say it here in ${target}, as simple as a ${level} learner can manage. Only the sentence, as they would say it themselves. When <meaning> is a single word, the word.
- term: the part of it worth keeping, as a dictionary would have it, 1 to 5 words: "run out of", "make up my mind". No leading "to" and no slots.
- note: when there is something to watch out for, one short line in ${voiceOf(tongues, level)}, otherwise null.`;
};
