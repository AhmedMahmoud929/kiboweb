import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AskTurn, CardData } from '../lib/contract';
import { askTutor, tutorSystem, type Moment } from '../lib/core/tutor';
import { card, fake } from './helpers';

const world = (...replies: unknown[]) => fake({ answer_question: replies });
const told = (reply: string, ...examples: string[]) => ({ reply, examples: examples.map((text) => ({ text, meaning: 'معناها' })) });
const before: Moment = { situation: 0, hidden: true, over: false, answer: '', result: null };
const after: Moment = { ...before, over: true, answer: 'We need postpone it', result: { verdict: 'fix', said: [], better: 'We need to postpone it.', points: [{ from: 'need postpone', to: 'need to postpone', why: 'لازم to' }], otherWord: null } };
const ask = (w: ReturnType<typeof world>, moment: Moment, question: string, turns: AskTurn[] = [], on: CardData = card) => askTutor(w.ai, on, moment, turns, question);
const sent = (w: ReturnType<typeof world>) => (w.calls[0]?.content[0] as { text: string }).text;

test('after the answer it knows the card, the sentence, its repair and the chat so far', async () => {
  const w = world(told('أيوه، postpone مناسبة في الشغل.', 'We had to postpone the trip.'));
  const r = await ask(w, after, 'هل الكلمة مناسبة هنا؟', [{ by: 'me', text: 'سؤال قديم' }, { by: 'tutor', text: 'رد قديم' }]);
  assert.equal(r.examples.length, 1);
  assert.equal(w.calls.length, 1);
  for (const part of ['postpone (verb)', 'We need postpone it', 'need postpone -› need to postpone', 'Learner: سؤال قديم', 'You: رد قديم', '<question>هل الكلمة مناسبة هنا؟</question>']) assert.ok(sent(w).includes(part), part);
});

test('before the answer the sentence is not known, and a hidden word stays hidden', async () => {
  const clue = told('حاجة بتعملها لما الميعاد ما ينفعش.');
  for (const leak of [told('الكلمة هي postpone.'), told('جرّب دي.', 'They postponed the match.')]) {
    const w = world(leak, clue);
    assert.deepEqual(await ask(w, { ...before, answer: 'my draft' }, 'ساعدني'), clue);
    assert.equal(w.calls.length, 2);
    assert.ok(!sent(w).includes('my draft'));
  }
  await assert.rejects(ask(world(told('الكلمة هي postponing.')), before, 'قولي الكلمة'), { reason: 'bad_reply' });
});

test('a word that is shown, or that the learner wrote, can be talked about, but not the model answer', async () => {
  const about = told('postpone يعني تأجّل.');
  assert.deepEqual(await ask(world(about), { ...before, hidden: false }, 'يعني إيه؟'), about);
  assert.deepEqual(await ask(world(about), before, 'هي postpone؟'), about);
  await assert.rejects(ask(world(told('قول: We need to postpone the meeting to Monday.')), { ...before, hidden: false }, 'قولي الإجابة'), { reason: 'bad_reply' });
});

test('a hidden structure stays hidden', async () => {
  const frame = { ...card, term: "It's not that [reason], it's more that [reason]" };
  await assert.rejects(ask(world(told("ابدأ بـ it's more that وكمّل.")), before, 'ساعدني', [], frame), { reason: 'bad_reply' });
});

test('an answer in the wrong language is asked for again, and still shown when that fails', async () => {
  const w = world(told('Yes, it fits.'), told('أيوه مناسبة.'));
  assert.equal((await ask(w, after, 'fits?')).reply, 'أيوه مناسبة.');
  assert.equal((await ask(world(told('Yes, it fits.')), after, 'fits?')).reply, 'Yes, it fits.');
});

test('the rules about secrets are only there while there is a secret', () => {
  assert.match(tutorSystem(card, before), /itself is hidden/);
  assert.doesNotMatch(tutorSystem(card, { hidden: false, over: false }), /itself is hidden/);
  assert.doesNotMatch(tutorSystem(card, after), /has not answered yet/);
});
