import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TalkFix } from '../lib/contract';
import { answerLine, howToSay, isMended, isRepaired, perMinute, reviewTalk, usedIn, veiled, writeScenes } from '../lib/core/talk';
import { timeOf } from '../lib/core/talk-sizes';
import { openStore } from '../lib/store';
import { createTalks } from '../lib/talks';
import { fake } from './helpers';

const learner = { learning: 'en', native: 'arz', level: 'B1' } as const;
const idea = { native: 'قولها إمتى', start: 'I bought these' };
const written = {
  title: 'The shoes that fell apart', place: 'الجزمة اتقطعت من أول يوم، والبياعة قدامك.', partner: { name: 'Dana', who: 'the shop assistant' },
  goals: ['احكي اللي حصل', 'اطلب فلوسك', 'اتفقوا على ميعاد'], opener: 'Hi, how can I help?', plan: 'She offers a new pair first.', ideas: [idea, idea], words: ['refund', 'made up'], queries: ['shoe shop', 'shop counter'],
};
const scene = { ...written, words: [], image: null };
const fix = { said: 'I buyed these shoes', better: 'I bought these shoes', from: 'buyed', to: 'bought', why: 'الماضي من buy هو bought.', kind: 'tense' as const };
const review = { praise: 'شرحت المشكلة بوضوح من أول جملة.', fixes: [fix], nicer: [], goals: [0, 9], model: null };
const line = (say: string, more = {}) => ({ say, reached: [0], over: false, ideas: [idea, idea], ...more });

test('a scene keeps only words that are the learner’s, and one without a partner is asked for again', async () => {
  const { ai, calls } = fake({ write_scenes: [{ scenes: [{ ...written, partner: null }] }, { scenes: [written] }] });
  const [made] = await writeScenes(ai, { ...learner, kind: 'chat', count: 1, words: [{ cardId: 'a', term: 'refund', gloss: 'money back', native: 'فلوس بترجع' }], slips: [], before: [], likes: '', wish: null });
  assert.deepEqual(made?.words.map((w) => w.term), ['refund']);
  assert.equal(calls.length, 2);
});

test('the partner’s line is only what is spoken', async () => {
  const { ai } = fake({ answer_line: [line('Dana: *sighs* Oh no. (looks at the shoes) Really?', { reached: [1, 1, 7] })] });
  const got = await answerLine(ai, { ...learner, scene, turns: [{ by: 'me', text: 'They broke.' }], toUse: null });
  assert.equal(got.say, 'Oh no. Really?');
  assert.deepEqual(got.reached, [1]);
});

test('feedback about something that was never said is asked for again, and left out in the end', async () => {
  const { ai, calls } = fake({ review_talk: [{ ...review, fixes: [fix, { ...fix, said: 'He go home', better: 'He goes home', from: 'go', to: 'goes' }] }] });
  const got = await reviewTalk(ai, { ...learner, kind: 'chat', scene, turns: [{ by: 'them', text: 'Hi!' }, { by: 'me', text: 'Hello, I buyed these shoes yesterday.' }] });
  assert.equal(calls.length, 2);
  assert.deepEqual(got.fixes.map((f) => f.to), ['bought']);
  assert.deepEqual(got.goals, [0]);
});

test('how to say something is in the language being learned', async () => {
  const { ai, calls } = fake({ how_to_say: [{ say: 'غيرت رأيي', term: 'x', note: null }, { say: 'I changed my mind.', term: 'change my mind', note: null }] });
  assert.equal((await howToSay(ai, learner, 'غيرت رأيي', '')).say, 'I changed my mind.');
  assert.equal(calls.length, 2);
});

test('a repaired sentence has the right part and lost the wrong one', () => {
  assert.ok(isRepaired('I bought these shoes', fix));
  assert.ok(!isRepaired('I buyed these shoes', fix));
  assert.ok(!isRepaired('bought', fix));
  const need = { from: 'need', to: 'need to', better: 'I need to go home' };
  assert.ok(isRepaired('I need to go home now', need));
  assert.ok(!isRepaired('I need go home', need));
});

test('words and structures count as used, and each time of a talk is shorter', () => {
  assert.ok(usedIn('I asked for refunds', 'refund', 'en'));
  assert.ok(usedIn("It's not that I'm lazy, it's more that I'm tired", "It's not that [wrong reason], it's more that [real reason]", 'en'));
  assert.ok(!usedIn("It's not that easy", "It's not that [wrong reason], it's more that [real reason]", 'en'));
  assert.ok(timeOf('B1', 1) > timeOf('B1', 2) && timeOf('B1', 2) > timeOf('B1', 3));
  assert.equal(perMinute('one two three four five', 30), 10);
});

const open = (replies: Record<string, unknown[]>, now?: () => number) => {
  const store = openStore(':memory:', now);
  const { deps, calls } = fake(replies, false);
  return { store, calls, talks: createTalks(store, () => deps) };
};

test('a conversation: a line can be said anew, a failed answer keeps nothing, and the second time gets the repairs', async () => {
  const { store, talks, calls } = open({ write_scenes: [{ scenes: [written] }], review_talk: [review], answer_line: [line('A new pair?'), new Error('down'), line('Fine.', { reached: [1] }), line('Bye!', { over: true })] });
  const id = await talks.wish('chat', 'giving shoes back');
  assert.equal(store.talks.begin(id).turns.length, 1);
  await talks.say(id, { at: 1, text: 'I buyed these shoes', aloud: true });
  assert.ok(store.talks.ready()[0]?.open);
  await assert.rejects(talks.say(id, { at: 3, text: 'No, thanks', aloud: true }));
  assert.equal(store.talks.get(id).rounds[0]?.turns.length, 3);
  await assert.rejects(talks.say(id, { at: 2, text: 'Out of turn', aloud: true }), /went on somewhere else/);
  const anew = await talks.say(id, { at: 1, text: 'I buyed these shoes, sorry', aloud: false });
  assert.deepEqual(anew.reached, [1]);
  assert.equal(anew.turns.length, 3);
  const done = await talks.finish(id, { text: null, seconds: 0, check: true, aloud: false });
  assert.equal(done.review?.fixes.length, 1);
  assert.equal(store.talks.ready().length, 0);
  assert.equal(store.talks.done(5)[0]?.times, 1);
  assert.equal(store.talks.finishedAt(0).length, 1);
  store.talks.begin(id);
  await talks.say(id, { at: 1, text: 'I bought these shoes', aloud: true });
  assert.match(JSON.stringify(calls.at(-1)?.content), /<to_use>.*bought/);
  store.close();
});

test('a mistake is asked again from the next day on, until it was right three times, and can be taken out', async () => {
  let days = 0;
  const { store, talks } = open({ review_talk: [{ ...review, model: 'I bought these shoes.' }] }, () => days * 86_400_000);
  const id = talks.blank();
  assert.equal(talks.blank(), id);
  store.talks.begin(id);
  const { review: got } = await talks.finish(id, { text: 'I buyed these shoes', seconds: 0, check: true, aloud: false });
  assert.equal(store.talks.get(id).scene.title, 'I buyed these shoes');
  assert.notEqual(talks.blank(), id);
  const slip = got?.fixes[0] as TalkFix;
  assert.equal(store.talks.slipCount(), 0);
  for (const [day, right] of [[1, true], [2, false], [3, true], [4, true], [8, true]] as const) {
    days = day;
    assert.equal(store.talks.slips()[0]?.id, slip.id, `day ${day}`);
    store.talks.answered(slip.id, right);
    assert.equal(store.talks.slipCount(), 0);
  }
  days = 300;
  assert.equal(store.talks.slipCount(), 0);
  store.talks.dropFix(slip.id);
  assert.equal(store.talks.get(id).rounds[0]?.review?.fixes.length, 0);
  assert.equal(store.talks.recent(5).length, 0);
  store.close();
});

test('two mistakes in one sentence are asked for once, and both have to be right', async () => {
  const both = { said: 'He go to home', better: 'He goes home', kind: 'verb form' as const };
  let days = 0;
  const { store, talks } = open({ review_talk: [{ ...review, fixes: [{ ...both, from: 'go', to: 'goes', why: 'مع He بنضيف s.' }, { ...both, from: 'to home', to: 'home', why: 'home من غير to.' }], model: 'He goes home.' }] }, () => days * 86_400_000);
  const id = talks.blank();
  store.talks.begin(id);
  await talks.finish(id, { text: 'He go to home', seconds: 0, check: true, aloud: false });
  days = 1;
  const [slip, ...more] = store.talks.slips();
  assert.ok(slip);
  assert.equal(more.length, 0);
  assert.match(slip.why, /s\..*to\./);
  assert.ok(!isRepaired('He goes to home', slip));
  assert.ok(isRepaired('He goes home', slip));
  store.close();
});

test('the same feedback failing leaves the round open, and it can end without feedback', async () => {
  const { store, talks } = open({ review_talk: [new Error('down')] });
  const id = talks.blank();
  store.talks.begin(id);
  await assert.rejects(talks.finish(id, { text: 'Hello there', seconds: 0, check: true, aloud: false }));
  assert.equal(store.talks.get(id).rounds[0]?.doneAt, null);
  assert.equal((await talks.finish(id, { text: 'Hello there', seconds: 0, check: false, aloud: false })).review, null);
  store.close();
});

test('a repair counts in a text only where the mistake was', () => {
  const am = { said: 'I am agree with you', from: 'am agree', to: 'agree' };
  assert.ok(!isMended('Well, I am agree with you.', am));
  assert.ok(isMended('Well, I agree with you.', am));
  const go = { said: 'He go home early', from: 'go', to: 'goes' };
  assert.ok(isMended('He goes home early. I go too.', go));
  assert.ok(!isMended('He go home early, she goes later.', go));
});

test('a hint does not say the answer', () => {
  assert.equal(veiled('هنا محتاجين الصفة broken، لأن broke معناها مفلس.', 'broken'), 'هنا محتاجين الصفة ___، لأن broke معناها مفلس.');
  assert.equal(veiled('Use a before a consonant, as in cat.', 'a'), 'Use ___ before ___ consonant, as in cat.');
  assert.equal(veiled('Say it (now).', 'what?'), 'Say it (now).');
});
