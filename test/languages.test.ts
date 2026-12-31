import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import type { CardData } from '../lib/contract';
import { makeCard } from '../lib/core/card';
import { markTerm, splitTask } from '../lib/core/mark';
import { checkSystem, lookupSystem, planSystem, writeSystem } from '../lib/core/prompts';
import { mend } from '../lib/core/heard';
import { joinSpoken } from '../lib/core/spoken';
import { dictionaryForm, letters, normaliseInput } from '../lib/core/term';
import { cardProblems } from '../lib/core/validate';
import { isFormOf, usesTerm } from '../lib/core/words';
import { isIn, LEARNING, LEARNING_INFO, NATIVE, NATIVE_INFO } from '../lib/languages';
import { openStore } from '../lib/store';
import { card, fake, plan } from './helpers';

const situation = { ask: { native: 'La réunion est demain, mais le client la veut lundi.', target: 'Der Kunde will einen anderen Tag.' }, task: 'Dis-le à ton chef.', answer: 'Wir haben das Treffen *verschoben*.', words: [{ target: 'Treffen', native: 'réunion' }, { target: 'haben', native: 'avons' }] };
const written = {
  ipa: '/x/', short: { native: 'reporter', target: 'auf später legen' }, meaning: { native: 'mettre à plus tard', target: 'etwas später machen' }, example: 'Wir mussten die Reise *verschieben*.',
  phrases: ['einen Termin verschieben', 'auf Montag verschieben', 'die Reise verschieben'], tip: null, situations: [{ ...situation, kind: 'moment' as const }, { ...situation, kind: 'tell' as const }, { ...situation, kind: 'write' as const }], facts: card.facts,
  worth: { verdict: 'learn' as const, why: 'On le dit tous les jours au travail.', instead: null },
};
const german: CardData = { ...card, ...written, learning: 'de', native: 'fr', term: 'verschieben' };

test('a German card explained in French is made and checked by the same rules', async () => {
  const w = fake({ plan_card: [{ ...plan, term: 'verschieben' }], write_card: [written] }, false);
  const made = await makeCard(w.deps, { text: 'verschieben', context: null, sure: false, learning: 'de', native: 'fr', level: 'A2', isKnown: () => false, onProgress: () => {} });
  assert.equal(made.status === 'ok' && made.card.learning, 'de');
  assert.match(w.calls.at(-1)?.system ?? '', /learner of German at CEFR level A2.*explanations in French/s);
  assert.deepEqual(cardProblems(german), [], 'irregular forms are not refused');
  assert.match(cardProblems({ ...german, short: { ...german.short, native: 'يأجل' } }).join(), /short\.native must be in French/);
  assert.match(cardProblems({ ...german, situations: [{ ...situation, words: [{ target: 'verschoben', native: 'reporté' }, { target: 'das', native: 'le' }] }, situation, situation] }).join(''), /^$/, 'an irregular form cannot be told apart');
});

test('every pair of languages has its own instructions', () => {
  for (const learning of LEARNING) {
    assert.match(planSystem(learning), new RegExp(`learner of ${LEARNING_INFO[learning].name}`));
    for (const native of NATIVE) {
      for (const text of [writeSystem('B1', 'none', { learning, native }), checkSystem('B1', { learning, native }), lookupSystem({ learning, native }, 'B1')]) {
        if (learning === native) assert.doesNotMatch(text, /\p{Script=Arabic}|Two languages/u);
        assert.ok(text.includes(LEARNING_INFO[learning].name) && text.includes(NATIVE_INFO[native].name), `${learning} ${native}`);
        assert.doesNotMatch(text, /undefined|\[object/);
        if (NATIVE_INFO[native].script === 'Latin') assert.doesNotMatch(text, /\p{Script=Arabic}/u, `${learning} ${native}`);
      }
      for (const kind of ['situation', 'tell', 'write', 'translate'] as const) assert.deepEqual(splitTask(NATIVE_INFO[native][kind].join(' ')), { ask: NATIVE_INFO[native][kind][0], task: NATIVE_INFO[native][kind][1] }, `${kind} ${native}`);
      assert.ok(isIn(native, (['situation', 'tell', 'write', 'translate'] as const).map((kind) => NATIVE_INFO[native][kind].join(' ')).join(' ')));
    }
  }
});

test('forms and marks outside English', () => {
  assert.equal(isFormOf('termine', 'termin', 'de'), true);
  assert.equal(isFormOf('partir', 'parler', 'fr'), false);
  assert.equal(dictionaryForm('Termin', 'de'), 'Termin');
  assert.equal(dictionaryForm('Rendez-vous', 'fr'), 'rendez-vous');
  assert.equal(markTerm('Wir haben die Reise verschoben, leider.', 'verschieben', 'de', 'Wir haben das Treffen *verschoben*.'), 'Wir haben die Reise *verschoben*, leider.');
  assert.equal(markTerm('Er *ging* nach Hause.', 'gehen', 'de'), 'Er *ging* nach Hause.');
  assert.equal(markTerm('Er ging nach Hause.', 'gehen', 'de'), null);
});

test('Turkish words are known under their endings', () => {
  const forms: Record<string, string> = {
    ev: 'evde evler evlerimizden evdeyim', kitap: 'kitabı kitaplar kitabımı', renk: 'rengi renkler', çocuk: 'çocuğu çocuklar', isim: 'ismi isimler', şehir: 'şehrin şehirde', ağız: 'ağzım', su: 'suyu', randevu: 'randevum randevuyu',
    gelmek: 'geliyorum geldi gelmedim gelecek gelirse gelmeyi geldiğinde gelince gelmişti', gitmek: 'gidiyorum gitti gideceğim gidince', yapmak: 'yapıyor yaptım yapamadım yapılıyor yapmalıyım yaparken yaptıktan', başlamak: 'başlıyor başladı başlayacağım', söylemek: 'söylüyor söyledi', ertelemek: 'erteledik ertelememiz erteliyoruz', demek: 'diyor dedi', yemek: 'yiyorum yedim', ışık: 'ışığı Işıklar', İstanbul: 'İstanbul’dan',
  };
  for (const [base, all] of Object.entries(forms)) for (const form of all.split(' ')) assert.ok(usesTerm(`Bugün ${form} ama`, base, 'tr'), `${form} is ${base}`);
  for (const [form, base] of [['atlamak', 'at'], ['ateş', 'at'], ['kalem', 'kalmak'], ['evet', 'ev'], ['yapı', 'yaprak'], ['gelir', 'gitmek'], ['suç', 'su'], ['başka', 'baş'], ['alan', 'ay'], ['yıldız', 'yıl']]) assert.equal(isFormOf(form!, base!, 'tr'), false, `${form} is not ${base}`);
});

test('a long word that only looks like endings is answered at once', () => {
  const start = performance.now();
  assert.equal(isFormOf(`ev${'in'.repeat(200)}x`, 'ev', 'tr'), false);
  assert.equal(isFormOf(`gel${'in'.repeat(200)}x`, 'gelmek', 'tr'), false);
  assert.ok(performance.now() - start < 1000);
});

test('the two letters i of Turkish keep apart, and are the same large and small', () => {
  assert.equal(letters('İyi misin?'), letters('iyi misin'));
  assert.equal(letters('Işık'), letters('ışık'));
  assert.notEqual(letters('kız'), letters('kiz'));
  assert.equal(letters('It Is IT'), 'itisit');
  assert.equal(dictionaryForm('Irmak', 'tr'), 'ırmak');
  assert.equal(normaliseInput('İPTAL ETMEK'), 'iptal etmek');
  assert.equal(mend('İyi aksamlar dostum', [{ from: 'aksamlar', to: 'akşamlar' }]), 'İyi akşamlar dostum');
  assert.equal(joinSpoken(['Dün gittim.', 'İşten sonra'], 'tr'), 'Dün gittim işten sonra');
  assert.equal(markTerm('Toplantıyı erteledik.', 'ertelemek', 'tr'), 'Toplantıyı *erteledik*.');
});

test('each language has its own words, level and hours', () => {
  const store = openStore(':memory:');
  store.enqueue([{ text: 'postpone' }]);
  const english = store.takeQueued();
  assert.ok(english);
  store.setMade(english.id, card);
  store.accept([english.id]);
  store.log('lesson', 90);
  store.saveSettings({ level: 'B2', goal: 'C1', goalHours: 50 });

  assert.deepEqual([store.saveSettings({ learning: 'de' })].map((s) => [s.level, s.goal, s.goalHours]), [['A1', 'A2', 200]]);
  assert.equal(store.words().length + store.queue().length + store.counts().total + store.progress().hours, 0);
  assert.equal(store.progress().streak.count, 1, 'any language keeps the streak');
  assert.equal(store.find('postpone'), null);
  assert.equal(store.enqueue([{ text: 'Postpone' }]), 1, 'the same letters can be a word of both');
  assert.equal(store.batch()[0]?.learning, 'de');
  assert.equal(store.levelIn('en'), 'B2');

  const back = store.saveSettings({ learning: 'en' });
  assert.deepEqual([back.level, back.goal, back.goalHours, store.words().length, store.progress().hours], ['B2', 'C1', 50, 1, 1.5]);
});

test('every language to learn has its picture for the setup', () => {
  for (const learning of LEARNING) assert.ok(existsSync(`public/welcome/languages-${learning}.webp`), learning);
});
