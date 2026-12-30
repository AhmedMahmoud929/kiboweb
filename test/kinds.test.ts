import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PromptKind } from '../lib/contract';
import { checkAnswer } from '../lib/core/check';
import { explainedCard } from '../lib/core/explained';
import { kindOf, kindProblems, translates } from '../lib/core/kinds';
import { situationsSystem, writeSystem } from '../lib/core/prompts';
import { newSituations } from '../lib/core/situations';
import { card, fake } from './helpers';

const of = (...kinds: (PromptKind | undefined)[]) => ({ ...card, situations: kinds.map((kind, i) => ({ ...card.situations[i]!, kind })) });

test('about one question in four is a sentence to translate, and none where one language does both jobs', () => {
  const terms = 'hinder cultivate dodge groggy habitat stumble dictate dormant mayhem epiphany strike rehab overturn flock obnoxious savant audition dread anchor perplexed'.split(' ');
  const some = terms.flatMap((t) => [0, 1, 2, 3].map((round) => translates(t, card, round))).filter(Boolean).length;
  assert.equal(some, terms.length * 3, 'three cards of four have one among their three');
  assert.ok(!translates('hinder', { learning: 'en', native: 'en' }, 1) && !translates('hinder', { learning: 'en', native: 'en' }, 2));
  assert.match(writeSystem('B1', 'none', card, true), /exactly one of the three/);
  assert.match(writeSystem('B1', 'none', card, false), /do not use it for this word/);
  assert.match(situationsSystem('B1', { learning: 'en', native: 'en' }), /never use it here/);
});

test('the questions of a card are of different kinds', async () => {
  assert.deepEqual(kindProblems(of('moment', 'tell', 'write')), []);
  assert.deepEqual(kindProblems(of('write', 'write', 'translate')), []);
  assert.equal(kindProblems(of('moment', 'moment', 'moment')).length, 1);
  assert.equal(kindProblems(of('translate', 'translate', 'tell')).length, 1);
  assert.equal(kindProblems({ ...of('moment', 'tell', 'translate'), native: 'en' }).length, 1);
  const fresh = (kinds: PromptKind[]) => ({ situations: of(...kinds).situations.map((s, i) => ({ ...s, ask: { ...s.ask, target: `Day ${i} is new. Say it.` }, answer: `We *postpone* it for ${i + 2} days.`, words: [{ target: 'days', native: 'أيام' }, { target: 'for', native: 'لمدة' }] })) });
  const { deps, calls } = fake({ new_situations: [fresh(['moment', 'moment', 'moment']), fresh(['write', 'tell', 'translate'])] });
  assert.deepEqual((await newSituations(deps.ai, card, [])).map((s) => s.kind), ['write', 'tell', 'translate']);
  assert.equal(calls.length, 2);
});

test('an answer is checked for what was asked', async () => {
  const reply = { verdict: 'correct', usedWord: true, better: 'We had to postpone our trip.', points: [], otherWord: null, heard: [], native: { say: 'We had to postpone our trip.', note: 'كده تمام.' } };
  const asked = async (kind: PromptKind | undefined, native = card.native) => {
    const { deps, calls } = fake({ check_sentence: [reply] });
    await checkAnswer(deps.ai, { ...of(kind, 'tell', 'write'), native }, 0, 'We had to postpone our trip.');
    return { system: calls[0]?.system ?? '', content: JSON.stringify(calls[0]?.content) };
  };
  const [moment, old, tell, write, translate] = await Promise.all([asked('moment'), asked(undefined), asked('tell'), asked('write'), asked('translate')]);
  assert.deepEqual(old, moment);
  assert.match(moment!.content, /<situation>The client/);
  assert.match(tell!.content, /<tell>The client/);
  assert.match(tell!.system, /true or invented/);
  assert.doesNotMatch(tell!.system, /than the situation asks/);
  assert.match(write!.system, /chatty word/);
  assert.match(translate!.content, /<translate>الاجتماع/, 'the sentence itself, and not what the card says about it in English');
  assert.match(translate!.system, /a part of the meaning of <translate> is missing/);
});

test('a sentence to translate is a moment again when the language explains itself', () => {
  const now = explainedCard(of('translate', 'tell', 'write'), 'en');
  assert.equal(kindOf(now.situations[0]!, now), 'moment');
  assert.equal(now.situations[0]?.task, 'Tell your manager the meeting has to move.');
  assert.equal(kindOf(explainedCard(now, 'arz').situations[0]!, card), 'translate');
});
