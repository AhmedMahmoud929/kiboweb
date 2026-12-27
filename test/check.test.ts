import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAnswer } from '../lib/core/check';
import { diffWords } from '../lib/core/diff';
import { mixedSounds } from '../lib/core/heard';
import { card, fake } from './helpers';

const check = (w: ReturnType<typeof fake>, answer: string) => checkAnswer(w.ai, card, 0, answer);
const world = (replies: unknown[]) => fake({ check_sentence: replies });
const said = 'We need postpone the meeting for Monday';
const points = [
  { from: 'need postpone', to: 'need to postpone', why: 'بعد need لازم تيجي to قبل الفعل.' },
  { from: 'for Monday', to: 'to Monday', why: 'لما تنقل ميعاد ليوم تاني، استخدم to.' },
];
const reply = (extra: Record<string, unknown> = {}) => ({ verdict: 'fix', usedWord: true, heard: [], native: { say: 'x', note: 'x' }, points, better: 'We need to postpone the meeting to Monday.', otherWord: null, ...extra });

test('the model answer is right without AI', async () => {
  const w = world([]);
  const r = await check(w, '  we NEED to postpone the meeting, to monday ');
  assert.deepEqual([r.verdict, r.better, r.points], ['correct', 'we NEED to postpone the meeting, to monday', []]);
  assert.equal(w.calls.length, 0);
});

test('lays the repair over the real sentence', async () => {
  const w = world([reply()]);
  const r = await check(w, said);
  assert.deepEqual(r.said, [
    { t: 'We need', k: 'plain' }, { t: 'to', k: 'added' }, { t: 'postpone the meeting', k: 'plain' }, { t: 'for', k: 'cut' }, { t: 'to', k: 'added' }, { t: 'Monday', k: 'plain' },
  ]);
  assert.deepEqual(r.points, points);
  assert.equal(w.calls.length, 1);
  assert.equal(w.calls[0]?.urgent, true);
});

test('case and punctuation are not corrections', async () => {
  assert.deepEqual(diffWords('can we go', 'Can we go?'), [{ t: 'can we go', k: 'plain' }]);
  assert.deepEqual(diffWords('', 'Go'), [{ t: 'Go', k: 'added' }]);
  const w = world([reply({ better: 'We need postpone, the meeting for Monday.', points: [] }), reply({ better: 'We need postpone, the meeting for Monday.', points: [] })]);
  assert.equal((await check(w, said)).verdict, 'correct');
});

test('a right sentence without the word is right, and the word is explained', async () => {
  const note = 'move صح هنا. postpone معناها تأجيل بالذات.';
  const w = world([reply({ verdict: 'correct', usedWord: false, points: [], better: 'Can we move the meeting?', otherWord: null }), reply({ verdict: 'correct', usedWord: false, points: [], better: 'Can we move the meeting?', otherWord: note })]);
  const r = await check(w, 'Can we move the meeting?');
  assert.deepEqual([r.verdict, r.otherWord, w.calls.length], ['correct', note, 2]);
});

test('bad points and Arabic in Latin letters are retried once', async () => {
  const [first, second] = points;
  const bad: Record<string, unknown>[] = [
    { points: [] },
    { points: [{ ...first, to: 'to delay' }] },
    { points: [{ ...first, to: 'to postpon' }] },
    { points: [{ ...first, from: 'we must' }] },
    { points: [{ ...first, from: 'the meeting', to: 'the meeting' }] },
    { points: [{ ...first, why: 'ا'.repeat(161) }] },
    { points: [{ ...first, why: 'bas كده' }] },
  ];
  for (const extra of bad) {
    const w = world([reply(extra), reply()]);
    assert.deepEqual((await check(w, said)).points, points, JSON.stringify(extra));
    assert.equal(w.calls.length, 2);
  }
  const four = world([reply({ points: [first, second, first, second] })]);
  assert.deepEqual((await check(four, said)).points, [first, second, first], 'a fourth one is dropped without asking again');
});

test('after a failed retry the points are cleaned, not lost', async () => {
  const [first] = points;
  const w = world([reply({ points: [{ ...first, from: 'we must' }, first] })]);
  assert.deepEqual((await check(w, said)).points, [first]);
  await assert.rejects(check(world([{ nonsense: 1 }]), said), { code: 'unavailable', reason: 'bad_reply' });
});

test('a wrong word is explained beside two grammar mistakes', async () => {
  const wrong = [
    { from: 'Since years', to: 'For years', why: 'for بتيجي مع المدة.' },
    { from: 'my family postpone', to: 'my family has postponed', why: 'حاجة بدأت زمان ولسه مستمرة.' },
    { from: 'that earth', to: 'that land', why: 'earth هي الكوكب أو التراب، إنما أرض الزراعة land.' },
  ];
  const w = world([reply({ points: wrong, better: 'For years my family has postponed work on that land.' })]);
  const r = await check(w, 'Since years my family postpone work on that earth');
  assert.deepEqual([r.points, w.calls.length], [wrong, 1]);
  assert.deepEqual(r.said.slice(-2), [{ t: 'earth', k: 'cut' }, { t: 'land.', k: 'added' }]);
});

test('a word the microphone got wrong is no mistake, and only when it was spoken', async () => {
  const spoken = 'there was a pic about hitting me and we need postpone it';
  const good = 'there was a bike about to hit me and we need to postpone it';
  const hit = [{ from: 'about hitting', to: 'about to hit', why: 'بعد about بنقول to.' }, { from: 'need postpone', to: 'need to postpone', why: 'بعد need لازم to.' }];
  const heard = [{ from: 'pic', to: 'bike' }];
  const say = (w: ReturnType<typeof fake>, text: string, aloud: boolean) => checkAnswer(w.ai, card, 0, text, aloud);
  const w = world([reply({ better: good, points: hit, heard })]);
  const r = await say(w, spoken, true);
  assert.deepEqual([r.points, r.heard, w.calls.length], [hit, heard, 1]);
  assert.ok(!r.said.some((p) => p.k !== 'plain' && /pic|bike/.test(p.t)), 'the sentence is shown as it was said');
  assert.match(w.calls[0]?.system ?? '', /The sentence was spoken/);

  const only = await say(world([reply({ better: 'We postponed it for a bike.', points: [], verdict: 'correct', heard })]), 'We postponed it for a Pic.', true);
  assert.deepEqual([only.verdict, only.better, only.heard], ['correct', 'We postponed it for a bike.', heard]);

  const typed = world([reply({ better: good, points: hit, heard })]);
  const t = await say(typed, spoken, false);
  assert.equal(t.heard, undefined);
  assert.ok(t.said.some((p) => p.k === 'cut' && p.t.includes('pic')));

  const ending = world([reply({ heard: [{ from: 'postpone', to: 'postponed' }] }), reply({ heard: [{ from: 'postpone', to: 'postponed' }] })]);
  assert.equal((await say(ending, said, true)).heard, undefined, 'a missing ending is a mistake of the learner');
  assert.equal(ending.calls.length, 2);
});

test('says it as a native speaker would, and leaves that out when it cannot be used', async () => {
  const native = { say: "Let's *postpone* the meeting to Monday.", note: 'كلمة postpone لوحدها بتقول كل ده.' };
  for (const extra of [{}, { verdict: 'correct', points: [], better: said }])
    assert.deepEqual((await check(world([reply({ native, ...extra })]), said)).native, native);
  for (const bad of [{ say: "Let's move it to Monday." }, { note: 'It is shorter.' }, { note: 'كده أحسن bas' }]) {
    const w = world([reply({ native: { ...native, ...bad } })]);
    const r = await check(w, said);
    assert.deepEqual([r.native, r.points, w.calls.length], [undefined, points, 1]);
  }
});

test('names the two sounds that were probably mixed up', () => {
  const mixed = (from: string, to: string) => { const m = mixedSounds({ from, to }); return m && `${m.heard}>${m.said}`; };
  assert.deepEqual([mixed('pic', 'bike'), mixed('pumped', 'bumped'), mixed('fan', 'van'), mixed('rapid', 'rabid'), mixed('sheep', 'ship')], ['p>b', 'p>b', 'f>v', 'p>b', null]);
});
