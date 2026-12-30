import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createNotes } from '../lib/notes';
import { openStore } from '../lib/store';

test('words noted while KiboWeb is closed are collected once, and leave the list when cards are made', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kiboweb-'));
  const store = openStore(':memory:');
  const notes = createNotes(store, dir);
  try {
    // Nothing was ever noted: there is no folder.
    assert.deepEqual(notes.list(), []);
    const folder = join(dir, 'notes');
    mkdirSync(folder);
    writeFileSync(join(folder, '1.txt'), '\uFEFFserendipity');
    writeFileSync(join(folder, '2.txt'), 'Serendipity');
    writeFileSync(join(folder, '3.txt'), 'get over it');
    writeFileSync(join(folder, '4.txt.new'), 'half');
    const list = notes.list();
    assert.deepEqual(list.map((n) => n.text).toSorted(), ['get over it', 'serendipity']);
    assert.deepEqual(readdirSync(folder), ['4.txt.new']);
    assert.equal(notes.list().length, 2);

    store.enqueue([{ text: 'serendipity' }]);
    const again = notes.list();
    assert.ok(again.find((n) => n.text === 'serendipity'));
    const [gone] = store.notes.take(again.filter((n) => n.text === 'get over it').map((n) => n.id));
    assert.equal(notes.list().length, 1);
    store.notes.add([gone!]);
    assert.equal(notes.list().length, 2);

    // Each language has its own list.
    store.saveSettings({ learning: 'de' });
    assert.deepEqual(notes.list(), []);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
