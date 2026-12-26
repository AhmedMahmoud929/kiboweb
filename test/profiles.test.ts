import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createLanguages } from '../lib/languages-kept';
import { createBackup } from '../lib/backup';
import { openStore, type Store } from '../lib/store';
import { card } from './helpers';

const NOON = new Date(2026, 11, 20, 12).getTime();
const GERMAN = { native: 'en', home: 'en', level: 'A2', goal: 'B1', goalHours: 150 } as const;
const add = (store: Store, term: string) => {
  store.enqueue([{ text: term }]);
  const { id, learning } = store.takeQueued()!;
  store.setMade(id, { ...card, term, learning });
  store.accept([id]);
  return id;
};
const brief = (store: Store) => store.profiles.list().map((p) => [p.learning, p.native, p.level, p.now, p.words]);

test('the data from before is the first language, and each language keeps its own level, words and explaining language', () => {
  const store = openStore(':memory:', () => NOON);
  store.setSetup('done');
  add(store, 'refund');
  assert.deepEqual(brief(store), [['en', 'arz', 'B1', true, 1]]);
  store.profiles.create('de', GERMAN);
  assert.deepEqual(brief(store), [['en', 'arz', 'B1', false, 1], ['de', 'en', 'A2', true, 0]]);
  add(store, 'Termin');
  store.saveSettings({ learning: 'en' });
  assert.deepEqual([store.settings().native, store.settings().level, store.words().length], ['arz', 'B1', 1]);
  assert.deepEqual([store.levelIn('de'), store.nativeIn('de')], ['A2', 'en']);
  store.profiles.edit('de', { level: 'B1', goal: 'B2' });
  store.profiles.edit('en', { goalHours: 300 });
  assert.equal(store.settings().goalHours, 300);
  store.saveSettings({ learning: 'de' });
  assert.deepEqual([store.settings().level, store.settings().goal, store.settings().native], ['B1', 'B2', 'en']);
  assert.throws(() => store.profiles.create('en', GERMAN), /already/);
  store.profiles.edit('de', { native: 'de' });
  assert.deepEqual([store.settings().native, store.settings().home], ['de', 'en'], 'the learned language can explain itself, with the language of before beside it');
  assert.throws(() => store.profiles.edit('fr', { level: 'A1' }), /don’t learn/);
  store.close();
});

test('a language looked at during the setup is not kept', () => {
  const store = openStore(':memory:', () => NOON);
  store.saveSettings({ learning: 'fr' });
  store.saveSettings({ learning: 'de', native: 'arz' });
  assert.deepEqual(brief(store).map(([l]) => l), ['de']);
  store.close();
});

test('a language that kept no explaining language never explains itself', () => {
  const store = openStore(':memory:', () => NOON);
  store.setSetup('done');
  store.profiles.create('de', GERMAN);
  assert.equal(store.saveSettings({ learning: 'en' }).native, 'arz');
  store.close();
});

test('deleting a language takes all of it, keeps the streak, and can be undone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kw-'));
  const clock = { now: NOON };
  const store = openStore(join(dir, 'kiboweb.db'), () => clock.now);
  const languages = createLanguages(store, createBackup(store, dir), dir);
  store.setSetup('done');
  add(store, 'refund');
  assert.throws(() => languages.remove('en'), /only language/);
  store.profiles.create('de', GERMAN);
  const id = add(store, 'Termin');
  store.review({ cardId: id, rating: 'good', answer: 'Ich habe einen Termin.', result: null });
  store.structures.addText('Es kommt darauf an.');
  for (let i = 0; i < 12; i++) store.tick(60);
  assert.equal(store.game.streak().count, 1);
  const before = store.profiles.list();
  languages.remove('de');
  assert.deepEqual(brief(store), [['en', 'arz', 'B1', true, 1]]);
  assert.equal(store.game.streak().count, 1, 'the day still counts');
  store.profiles.create('fr', GERMAN);
  languages.bringBack();
  store.profiles.edit('fr', {});
  store.saveSettings({ learning: 'de' });
  assert.deepEqual(store.profiles.list().find((p) => p.learning === 'de'), before.find((p) => p.learning === 'de'));
  assert.equal(store.get(id).reps, 1);
  assert.throws(() => languages.bringBack(), /no language/);
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
