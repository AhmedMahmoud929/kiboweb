import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CardData } from '../lib/contract';
import { makeCard } from '../lib/core/card';
import { explainedCard } from '../lib/core/explained';
import { lookUp } from '../lib/core/lookup';
import { newSituations } from '../lib/core/situations';
import { dictionaryForm } from '../lib/core/term';
import { cardProblems } from '../lib/core/validate';
import { findTerms, usesTerm } from '../lib/core/words';
import { tongueOf } from '../lib/languages';
import type { PromptKind } from '../lib/contract';
import { openStore } from '../lib/store';
import { card, fake, plan, written } from './helpers';

const NOON = new Date(2026, 11, 20, 12).getTime();
const moment = (ask: string, task: string, answer: string, kind: PromptKind = 'moment') => ({ kind, ask: { native: ask, target: '=' }, task, answer, words: [{ target: 'meeting', native: 'when people sit and talk about work' }, { target: 'Monday', native: 'the day after Sunday' }] });
const english = {
  ...written, short: { native: 'move to a later time', target: '=' }, meaning: { native: 'to do something later than you planned', target: '=' }, tip: null, worth: { verdict: 'learn' as const, why: 'People say it at work every day.', instead: null },
  situations: [
    moment('Two people are ill today.', 'Tell your team.', 'We need to *postpone* the meeting to Monday.'),
    moment('The client is late.', 'Tell your boss.', 'I *postponed* the meeting until Monday.'),
    moment('Nobody can come this week.', 'Write to them.', 'Can we *postpone* the meeting to Monday?', 'write'),
  ],
};
const job = { text: 'postpone', context: null, sure: false, learning: 'en', native: 'en', level: 'B1', isKnown: () => false, onProgress: () => {} } as const;

test('a card is made in the learned language alone, and never explains a word with itself', async () => {
  const bad = { ...english, short: { native: 'postpone it', target: '=' } };
  const w = fake({ plan_card: [plan], write_card: [bad, english] }, false);
  const made = await makeCard(w.deps, job);
  assert.ok(made.status === 'ok');
  assert.deepEqual(made.card.short, { native: 'move to a later time', target: 'move to a later time' });
  assert.equal(made.card.situations[0]?.ask.target, 'Two people are ill today. Tell your team.');
  const { system } = w.calls.at(-1) ?? {};
  assert.match(system ?? '', /One language: everything is in English.*level A2 knows/s);
  assert.doesNotMatch(system ?? '', /\p{Script=Arabic}/u);
  assert.equal(w.calls.length, 3, 'the first reply had the word in its own meaning');
  assert.match(cardProblems({ ...made.card, situations: made.card.situations.map((s) => ({ ...s, task: 'Postpone it.' })) }).join(), /task must not contain/);
});

test('a card from before is read in the learned language without the AI, and goes back unchanged', () => {
  const now = explainedCard(card, 'en');
  assert.equal(now.native, 'en');
  for (const text of [now.short.native, now.meaning.native, ...now.situations.flatMap((s) => [s.ask.native, s.task])]) assert.doesNotMatch(text, /\p{Script=Arabic}|postpone/iu);
  assert.deepEqual([now.home?.short, now.home?.meaning], [card.short.native, card.meaning.native]);
  assert.deepEqual({ ...explainedCard(now, 'arz'), home: undefined }, { ...card, home: undefined });
  // What it says in the learned language can have the word in it.
  const told = explainedCard({ ...card, short: { ...card.short, target: 'postpone' } }, 'en');
  assert.equal(told.short.native, card.meaning.target);
  assert.equal(explainedCard(card, 'arz'), card);
});

test('changing the language that explains changes what the pages get and not what is stored', () => {
  const store = openStore(':memory:', () => NOON);
  store.enqueue([{ text: 'postpone' }]);
  const { id } = store.takeQueued()!;
  store.setMade(id, card);
  store.accept([id]);
  store.saveSettings({ native: 'en' });
  assert.deepEqual([store.settings().native, store.settings().home], ['en', 'arz']);
  assert.equal(store.queue()[0]?.data.native, 'en');
  assert.equal(store.words()[0]?.data?.short.native, explainedCard(card, 'en').short.native);
  store.saveSettings({ native: 'arz' });
  assert.deepEqual(store.get(id).data, card);
  store.saveSettings({ native: 'fr' });
  assert.equal(store.settings().home, 'fr');
  assert.equal(store.get(id).data?.native, 'arz', 'another language needs a new card');
});

test('new situations for a card from before are in the learned language too', async () => {
  const now: CardData = explainedCard(card, 'en');
  const w = fake({ new_situations: [{ situations: english.situations.map((s, i) => ({ ...s, ask: { native: `${s.ask.native} It is day ${i}.`, target: '=' }, answer: s.answer.replace('Monday', `Monday ${i}`) })) }] });
  const made = await newSituations(w.ai, now, []);
  assert.match(made[0]?.ask.target ?? '', /day 0\. Tell your team\./);
});

test('a tapped word is explained with other words', async () => {
  const about = { type: 'noun' as const, cefr: 'B1' as const, topic: 'work' as const, phrase: null, structure: null, worth: { verdict: 'learn' as const, why: 'People use it at work.', instead: 'seller' } };
  const w = fake({ look_up: [{ term: 'supplier', meaning: 'a supplier of things', ...about }, { term: 'supplier', meaning: 'a company that sells you things', ...about }] });
  const looked = await lookUp(w.ai, { learning: 'en', native: 'en' }, 'B1', 'suppliers', 'We changed suppliers.');
  assert.equal(looked.meaning, 'a company that sells you things');
  assert.deepEqual([looked.type, looked.cefr, looked.topic], ['noun', 'B1', 'work']);
  assert.equal(looked.worth.instead, null, 'a word worth learning needs no other word');
});

test('a tapped word comes with whether it is worth learning', async () => {
  const groovy = { term: 'groovy', meaning: 'حلو أوي', type: 'adjective' as const, cefr: 'C1' as const, topic: 'culture' as const, phrase: null, structure: null };
  const look = async (...worth: object[]) => {
    const w = fake({ look_up: worth.map((one) => ({ ...groovy, worth: one })) });
    return { calls: w.calls, worth: (await lookUp(w.ai, { learning: 'en', native: 'arz' }, 'B1', 'groovy', 'What a groovy party!')).worth };
  };
  const why = 'كلمة من الستينات، ومحدش بيقولها بجد دلوقتي.';
  assert.deepEqual((await look({ verdict: 'skip', why, instead: 'Cool.' })).worth, { verdict: 'skip', why, instead: 'cool' });
  assert.equal((await look({ verdict: 'skip', why, instead: 'Groovy' })).worth.instead, null, 'the same word is no other word');
  const twice = await look({ verdict: 'skip', why: 'Nobody says it.', instead: null }, { verdict: 'skip', why, instead: null });
  assert.equal(twice.calls.length, 2, 'the reason has to be in the language that explains');
  assert.equal(twice.worth.why, why);
});

test('a text says itself which language it is in', () => {
  assert.equal(tongueOf('خلي بالك', { learning: 'en', native: 'en' }), 'arz');
  assert.equal(tongueOf('Be careful', { learning: 'en', native: 'arz' }), 'en');
  assert.equal(tongueOf('postpone معناها تأجيل', { learning: 'en', native: 'ar' }), 'ar');
  assert.equal(tongueOf('Vorsicht', { learning: 'de', native: 'fr' }), 'fr');
});

test('the meaning of a tapped word is told before the verdict', async () => {
  const answer = { term: 'leash', meaning: 'حبل الكلب', type: 'noun', cefr: 'B1', topic: 'daily life', worth: { verdict: 'learn', why: 'ده اسمه العادي.', instead: null }, phrase: null, structure: null };
  const told: string[] = [];
  const looked = await lookUp(async (call) => {
    const text = JSON.stringify(answer);
    for (let i = 10; i < text.length; i += 10) call.onText?.(text.slice(0, i));
    told.push('all');
    return { data: answer, model: 'm', inputTokens: 1, outputTokens: 1 };
  }, { learning: 'en', native: 'arz' }, 'B1', 'leash', 'The leash broke.', undefined, (m) => told.push(m.meaning));
  assert.deepEqual(told, ['حبل الكلب', 'all']);
  assert.equal(looked.worth.verdict, 'learn');
});

test('a tapped word can bring the expression it stands in, and selected words are one expression', async () => {
  const cold = { term: 'cold', meaning: 'برد', type: 'noun' as const, cefr: 'A2' as const, topic: 'health' as const, phrase: null, structure: null, worth: { verdict: 'learn' as const, why: 'الكل بيقولها.', instead: null } };
  const look = async (word: string, answer: object) => {
    const w = fake({ look_up: [{ ...cold, ...answer }] });
    return { calls: w.calls, looked: await lookUp(w.ai, { learning: 'en', native: 'arz' }, 'B1', word, "I'm over my cold.") };
  };
  const whole = { term: 'Be over a cold', meaning: 'خف من البرد' };
  assert.deepEqual((await look('cold', { phrase: whole })).looked.phrase, { ...whole, term: 'be over a cold' });
  for (const phrase of [{ ...whole, term: 'cold' }, { ...whole, term: 'be over [something]' }, { ...whole, meaning: 'not ill any more' }]) {
    const { calls, looked } = await look('cold', { phrase });
    assert.deepEqual([looked.phrase, calls.length], [null, 1], 'left out without asking again');
  }
  const { calls, looked } = await look('over my cold', { ...whole, type: 'phrase', phrase: whole });
  assert.deepEqual([looked.term, looked.phrase], ['be over a cold', null]);
  assert.match(JSON.stringify(calls[0]?.content), /<selection>over my cold/);
});

test('a tapped word can bring the structure around it, and is looked up with what was said before', async () => {
  const thing = { term: 'thing', meaning: 'حاجة', type: 'noun' as const, cefr: 'A1' as const, topic: 'ideas' as const, phrase: null, worth: { verdict: 'learn' as const, why: 'الكل بيقولها.', instead: null } };
  const frame = { frame: 'The thing about [topic] is that [what you think].', meaning: 'بتقدّم بيها رأيك', gloss: 'giving your main point' };
  const look = async (word: string, structure: object | null) => {
    const w = fake({ look_up: [{ ...thing, structure }] });
    return { calls: w.calls, looked: await lookUp(w.ai, { learning: 'en', native: 'arz' }, 'B1', word, 'The thing about trains is that they are late.', undefined, undefined, 'Why do you drive?') };
  };
  const { calls, looked } = await look('thing', frame);
  assert.equal(looked.structure?.frame, 'The thing about [topic] is that [what you think]');
  assert.match(JSON.stringify(calls[0]?.content), /<before>Why do you drive\?/);
  for (const bad of [{ ...frame, frame: 'the thing about trains' }, { ...frame, frame: '[one] [two]' }, { ...frame, meaning: 'your opinion' }]) {
    const one = await look('thing', bad);
    assert.deepEqual([one.looked.structure, one.calls.length], [null, 1], 'left out without asking again');
  }
  assert.equal((await look('The thing about trains', frame)).looked.structure, null);
});

test('a phrase keeps its own words', () => {
  assert.equal(dictionaryForm("I'm over it.", 'en'), "I'm over it");
  assert.equal(dictionaryForm('To be honest,', 'en'), 'to be honest');
  assert.equal(dictionaryForm('to make up your mind', 'en'), 'make up your mind');
  assert.ok(usesTerm("She's finally over her cold", 'be over a cold', 'en'));
  assert.ok(usesTerm("I am over it now", "I'm over it", 'en'));
});

test('added words and phrases are found in a text in the form they have there', () => {
  const found = (text: string, ...terms: string[]) => findTerms(text, terms, 'en').map(([from, to]) => text.slice(from, to));
  assert.deepEqual(found('He picked up a tin spoon, not tiny tins.', 'tin'), ['tin', 'tins']);
  assert.deepEqual(found("I'm over my cold, but it is cold.", 'be over a cold'), ['over my cold']);
  assert.deepEqual(found('She made up her mind and put it off.', 'make up your mind', 'put off'), ['made up her mind', 'put it off']);
  assert.deepEqual(found("It is over. I'm over it.", "I'm over it"), ["I'm over it"]);
  assert.deepEqual(found('We went out for a walk.', 'go out', 'walk', 'out for a walk'), ['went out', 'walk']);
  const text = 'Der Termin ist morgen.';
  assert.deepEqual(findTerms(text, ['Termin'], 'de').map(([from, to]) => text.slice(from, to)), ['Termin']);
});

test('a word is new from the moment it is added until its first review', () => {
  let time = NOON;
  const store = openStore(':memory:', () => time);
  store.enqueue([{ text: 'postpone' }]);
  assert.deepEqual(store.fresh(), ['postpone']);
  const { id } = store.takeQueued()!;
  store.setMade(id, card);
  assert.deepEqual(store.fresh(), [card.term]);
  store.accept([id]);
  assert.deepEqual(store.fresh(), [card.term]);
  time += 1000;
  store.review({ cardId: id, rating: 'good', answer: 'a', result: null });
  assert.deepEqual(store.fresh(), []);
});
