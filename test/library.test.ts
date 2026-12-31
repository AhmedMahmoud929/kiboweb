import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { linesOfText, marked, matchFeed, metIn, nameOf, readPage, readPlaylist, tedNames, topicOf, type FeedItem } from '../lib/core/episodes';
import { isLesson, portionsOf, readScript, readShow, readable, withTimes, withTimesBetween } from '../lib/core/shows';
import { SHOW_VIDEOS } from '../lib/core/series';
import { sourcesOf } from '../lib/core/sources';
import { matchVideos } from '../lib/core/thumbs';
import { translate, translateLines } from '../lib/core/lookup';
import { findAnswer, writeQuiz } from '../lib/core/quiz';
import { createLibrary } from '../lib/library';
import { fetchList } from '../lib/library-source';
import { openStore } from '../lib/store';
import { card, fake } from './helpers';

const LINES = ['Many people hesitate before they buy a present.', 'Some always postpone their shopping.', 'It takes a lot of patience.', 'Shops close at midnight in winter.', 'Practical things make people happier.', 'A simple umbrella can be better.', 'The person matters more than the present.', 'Whatever you choose, enjoy it.', 'See you next time.'];

test('titles become names, topics and names on ted.com', () => {
  assert.equal(nameOf({ source: 'teded', title: 'Why do we dream? - Amy Adkins' }).speaker, 'Amy Adkins');
  assert.equal(nameOf({ source: 'teded', title: 'Why do we dream? - Amy Adkins' }).name, 'Why do we dream?');
  assert.ok(tedNames('Why do we dream? - Amy Adkins').includes('amy_adkins_why_do_we_dream'));
  assert.equal(topicOf('Why do we eat popcorn at the movies?'), 'food');
  assert.equal(topicOf('Zzz'), null);
});

test('an episode finds its own description, and another one gets none', () => {
  const item = (title: string): FeedItem => ({ title, about: title, page: null, at: 0 });
  const found = matchFeed(['How to love winter ⏲️ 6 Minute English', 'Something else entirely'], [item('How to love winter'), item('Ghosting hurts')]);
  assert.deepEqual(found.map((f) => f?.title), ['How to love winter', undefined]);
});

test('the words of the learner are found in what is said, and marked', () => {
  const words = [{ term: 'postpone' }, { term: 'hinder' }];
  assert.deepEqual(metIn('They postponed it.', words, 'en'), [{ term: 'postpone' }]);
  assert.equal(marked('They postponed it.', ['postpone'], 'en'), 'They *postponed* it.');
  assert.equal(linesOfText(LINES.join('\n')).length, LINES.length);
  assert.equal(typeof readPage('<html><body><p>no transcript</p></body></html>'), 'string');
  assert.deepEqual(readPlaylist({}, 'bbc'), { videos: [], next: [] });
});

test('questions are only kept with words that were really said', async () => {
  const word = (term: string, line: string) => ({ term, gloss: 'x', native: 'كلمة', line });
  const quiz = {
    level: 'B1', talk: 'What do you do?', events: ['One a.', 'Two b.', 'Three c.', 'Four d.'],
    choices: [0, 1, 2].map((right) => ({ ask: 'Why?', options: ['a a', 'b b', 'c c'], right, why: 'عشان كده.' })),
    words: [word('hesitate', LINES[0] ?? ''), word('patience', LINES[2] ?? ''), word('umbrella', LINES[5] ?? ''), word('dragon', 'A dragon came.')],
  };
  const w = fake({ write_quiz: [quiz] });
  const made = await writeQuiz(w.ai, { said: LINES.join('\n'), known: [], level: 'B1', learning: 'en', native: 'arz' });
  assert.deepEqual(made.words.map((x) => x.term), ['hesitate', 'patience', 'umbrella']);
});

test('the answer of a question is found in the lines, and only where they are', async () => {
  const lines = LINES.map((text, i) => ({ from: i * 3, to: i * 3 + 3, text }));
  const about = { lines, question: 'What makes people happier?', answers: ['Practical things'], level: 'B1' as const, learning: 'en' as const, native: 'arz' as const };
  const good = { spots: [{ first: 5, last: 6 }], explained: 'بيقول إن الحاجات العملية بتفرّح الناس أكتر.' };
  const w = fake({ find_answer: [{ ...good, spots: [{ first: 9, last: 40 }] }, good] });
  assert.deepEqual(await findAnswer(w.ai, about), { spots: [{ first: 4, last: 5 }], explained: good.explained });
  assert.equal(w.calls.length, 2);
  // Four events need four places, and the explanation is in the learner's language.
  await assert.rejects(findAnswer(fake({ find_answer: [good] }).ai, { ...about, answers: ['a', 'b', 'c', 'd'] }));
  await assert.rejects(findAnswer(fake({ find_answer: [{ ...good, explained: 'Practical things.' }] }).ai, about));
});

test('the library keeps its lists, says when nothing came, and takes a pasted text', async () => {
  const store = openStore(':memory:');
  const none = createLibrary(store, () => fake({}).deps, { get: async () => { throw new Error('offline'); }, pause: 0 });
  none.open();
  await none.settled();
  // The show videos are listed here, so they still appear when the other lists cannot be fetched.
  assert.equal(none.state().state, 'ready');
  assert.equal(none.find({ source: 'shows', topic: null, series: null, show: 'all', q: '', from: 0 }).total, SHOW_VIDEOS.length);

  store.episodes.add('bbc', [{ id: 'aaaaaaaaaaa', source: 'bbc', title: 'How to buy gifts ⏲️ 6 Minute English', seconds: 370 }], 'last');
  store.episodes.setLines('aaaaaaaaaaa', linesOfText(LINES.join('\n')));
  store.enqueue([{ text: 'postpone' }]);
  const made = store.takeQueued();
  assert.ok(made);
  store.setMade(made.id, card);
  store.accept([made.id]);
  const library = createLibrary(store, () => fake({}).deps);
  assert.equal(library.find({ source: 'bbc', topic: null, series: null, show: 'all', q: 'gifts', from: 0 }).total, 1);
  assert.equal(library.find({ source: 'teded', topic: null, series: null, show: 'all', q: '', from: 0 }).total, 0);
  const open = library.episode('aaaaaaaaaaa', 'claude-code');
  assert.deepEqual([open.text, open.mine.map((m) => m.term)], ['ready', ['postpone']]);
  const text = library.toStructures('aaaaaaaaaaa');
  assert.equal(library.toStructures('aaaaaaaaaaa'), text, 'only once');
});

test('a translation in the wrong language is asked for again', async () => {
  const w = fake({ translate: [{ translation: 'They had to delay it.' }, { translation: 'اضطروا يأجلوه.' }] });
  assert.equal(await translate(w.ai, { learning: 'en', native: 'arz' }, 'B1', 'They had to postpone it.'), 'اضطروا يأجلوه.');
  assert.equal(w.calls.length, 2);
});

test('several lines are translated together, and none may be missing', async () => {
  const line = (number: number, translation: string) => ({ number, translation });
  const w = fake({ translate_lines: [{ lines: [line(1, 'الشباك بيعد المطر')] }, { lines: [line(2, 'Oh, oh'), line(1, 'الشباك بيعد المطر')] }] });
  assert.deepEqual(await translateLines(w.ai, { learning: 'en', native: 'arz' }, 'B1', ['The window counts the rain', 'Oh, oh']), ['الشباك بيعد المطر', 'Oh, oh']);
  assert.equal(w.calls.length, 2);
});

const feed = (items: string) => `<rss><channel><title>A show</title>${items}</channel></rss>`;
const item = (n: number, inside = '') => `<item><title><![CDATA[E${n} El caf\u00e9 - Espa\u00f1ol Intermedio]]></title><guid>key-${n}</guid><link>https://example.com/${n}?from=feed</link><itunes:duration>00:20:00</itunes:duration><enclosure url="https://example.com/${n}.mp3" type="audio/mpeg"/>${inside}</item>`;
const script = '<podcast:transcript url="https://example.com/t.html" type="text/html"/><podcast:transcript url="https://example.com/t.vtt" type="text/vtt"/>';

test('a feed becomes episodes, with the best of its texts', () => {
  const [one, two] = readShow(feed(item(1, script) + item(2) + '<item><title>No sound</title></item>'), 'coach');
  assert.deepEqual([one?.key, one?.seconds, one?.audio, one?.page, one?.script], ['key-1', 1200, 'https://example.com/1.mp3', 'https://example.com/1', 'https://example.com/t.vtt']);
  assert.equal(two?.script, null);
  const names = [['coach', 'E7 El caf\u00e9 - Espa\u00f1ol Intermedio', 'El caf\u00e9'], ['slowgerman', 'Der Zug \u2013 SG #210', 'Der Zug'], ['immer', '12: Der Zug | Learn German Listening Practice', 'Der Zug'], ['listening', 'English Listening - Trains', 'Trains'], ['onair', 'Il treno \ud83d\ude82 - Ep. 2 (stagione 12)', 'Il treno']] as const;
  for (const [source, title, name] of names) assert.equal(nameOf({ source, title }).name, name);
});

test('texts of podcasts become sentences', () => {
  assert.deepEqual(readable('Am 3. Oktober ist frei. \u201eGut\u201c, sagt sie. \u00bfY t\u00fa?').map((l) => l.text), ['Am 3. Oktober ist frei.', '\u201eGut\u201c, sagt sie.', '\u00bfY t\u00fa?']);
  const vtt = readScript('WEBVTT\n\n00:00:01.000 --> 00:00:05.000\nSpeaker 0: Hola a todos. Hoy hablamos.\n\n00:00:05.000 --> 00:00:07.000\nSpeaker 1: Muy bien.\n\n00:00:07.000 --> 00:00:08.000\nVamos.\n');
  assert.deepEqual(vtt.map((l) => l.text), ['Hola a todos.', 'Hoy hablamos.', 'Muy bien.', 'Vamos.']);
  assert.ok((vtt[0]?.to ?? 0) > 1 && vtt[0]?.to === vtt[1]?.from && Math.round(vtt[1]?.to ?? 0) === 5);
  const said = (who: string, text: string) => `<cite>${who}</cite><p>${text}</p>\n`;
  const page = readScript(['Ciao!', 'Come va?', 'Bene.'].map((t) => said('Anna', t)).join('').replaceAll('</cite>', '</cite>\n'));
  assert.equal(page[0]?.text, 'Anna: Ciao!');
});

test('a written text takes the times of what a machine heard, unless it is another one', () => {
  const written = readable('Der Zug f\u00e4hrt um acht Uhr ab. Wir warten am Bahnsteig. Dann steigen wir ein.');
  const heard = [{ from: 1, to: 4, text: 'der zug fehrt um acht uhr ab' }, { from: 4, to: 6, text: 'wir warten am bahnsteig' }, { from: 7, to: 9, text: 'dann steigen wir ein' }];
  const timed = withTimes(written, heard);
  assert.deepEqual(timed?.map((l) => [l.from, Math.round(l.to)]), [[1, 4], [4, 6], [7, 9]]);
  assert.equal(withTimes(written, [{ from: 0, to: 9, text: 'etwas ganz anderes wird hier heute erz\u00e4hlt' }]), null);
});

test('a story told in Turkish and then with its English gets the times of the second telling', () => {
  const said = [['Kedi pencerede oturuyordu.', 'The cat was sitting at the window.'], ['Ayşe kapıyı açtı.', 'Ayşe opened the door.'], ['Dışarıda yağmur vardı.', 'It was raining outside.'], ['Kedi eve girdi.', 'The cat came into the house.']];
  const notes = `<b>A story</b><br />Story Transcript:<br /><br />${said.map(([tr, en]) => `Tr: ${tr}<br />En: ${en}<br /><br />`).join('')}Vocabulary Words:<ul><li>cat: kedi</li></ul>`;
  const [story] = readShow(feed(`<item><title>The Cat</title><guid>c</guid><itunes:duration>1000</itunes:duration><enclosure url="https://example.com/c.mp3"/><description><![CDATA[${notes}]]></description>${script}</item>`), 'fluent');
  assert.ok(story?.pairs && isLesson(story) && !isLesson({ ...story, pairs: null }));
  assert.deepEqual(story.pairs.map((p) => [p.text, p.english]), said);
  const heard = [
    { from: 90, to: 94, text: 'The cat was sitting at the window.' }, { from: 300, to: 303, text: "Let's take another listen." },
    { from: 304, to: 307, text: 'Kedi pencerede oturuyordu.' }, { from: 308, to: 310, text: 'The cat was sitting at the window.' },
    // The Turkish of the second one was not understood.
    { from: 315, to: 317, text: 'Ayşe opened the door.' }, { from: 318, to: 321, text: 'Dışarıda yağmur vardı.' }, { from: 322, to: 324, text: 'It was raining outside.' },
    { from: 325, to: 327, text: 'Kedi eve girdi.' }, { from: 328, to: 330, text: 'The cat came into the house.' }, { from: 340, to: 343, text: "Here are today's vocabulary words." },
  ];
  const timed = withTimesBetween(story.pairs, heard);
  assert.deepEqual(timed?.map((l) => [Math.round(l.from), Math.round(l.to)]), [[304, 307], [310, 315], [318, 321], [325, 327]]);
  assert.ok(timed.every((l) => l.english === undefined));
  assert.equal(withTimesBetween(story.pairs, [{ from: 300, to: 320, text: 'Something else is told here.' }]), null);
  assert.deepEqual(portionsOf(1000, timed), [], 'the greeting before the text is not a part');
});

test('the simple news are read without the words of the day and the offers', () => {
  const news = (title: string) => readShow(feed(`<item><title>${title}</title><guid>n</guid><itunes:duration>00:04:00</itunes:duration><enclosure url="https://example.com/n.mp3"/><description><![CDATA[<p>To enjoy longer episodes, please subscribe</p><p><strong>Köprü: Bridge</strong></p><p>—</p><p>Bugün 3 Mart 2024 Pazar.</p><p>Köprü Açıldı</p><p>Şehirde yeni bir köprü açıldı.</p><p>İnsanlar çok mutlu.</p><p>To hear the rest of the episode, please subscribe.</p>]]></description></item>`), 'haberler')[0];
  const one = news('3 Mart 2024 Pazar - News in Simple Turkish: Learn Turkish with the news!');
  assert.equal(one?.text, 'Bugün 3 Mart 2024 Pazar.\nKöprü Açıldı\nŞehirde yeni bir köprü açıldı.\nİnsanlar çok mutlu.');
  assert.deepEqual([one?.about, nameOf(one!).name], ['Köprü Açıldı', '3 Mart 2024 Pazar']);
  assert.equal(news('[Premium] 3 Mart 2024')?.text, null);
});

test('only long episodes have parts, and each begins with a sentence', () => {
  const lines = Array.from({ length: 240 }, (_, i) => ({ from: i * 5, to: i * 5 + 4, text: 'One sentence.' }));
  assert.deepEqual(portionsOf(600, lines), []);
  const parts = portionsOf(1200, lines);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts.map((p) => p.from), parts.map((p) => lines[p.line]?.from));
  assert.equal(parts.at(-1)?.to, 1200);
  assert.equal(portionsOf(1200, lines.map((l) => ({ ...l, from: 0, to: 0 }))).length, 3);
});

test('each language has its own sources, and a podcast is added once with its sound', async () => {
  const store = openStore(':memory:');
  store.saveSettings({ learning: 'es' });
  const get = (async (url: string | URL | Request) => String(url).endsWith('.rss') ? new Response(feed(item(2, script) + item(1, script) + item(3))) : new Response('')) as typeof fetch;
  const library = createLibrary(store, () => fake({}).deps, { get, pause: 0 });
  library.open();
  await library.settled();
  const state = library.state();
  assert.deepEqual([state.state, state.sources, state.topics], ['ready', sourcesOf('es'), false]);
  const { episodes } = library.find({ source: 'coach', topic: null, series: null, show: 'all', q: '', from: 0 });
  assert.equal(episodes.length, 2, 'one without a text is left out');
  const id = episodes[0]?.id ?? '';
  assert.match(id, /^coach-[\w-]+$/);
  assert.equal(store.episodes.get(id).audio, 'https://example.com/2.mp3');
  store.episodes.setLines(id, [{ from: 1, to: 2, text: 'Hola.' }]);
  const text = library.toStructures(id);
  assert.equal(store.structures.text(text).video?.audio, 'https://example.com/2.mp3');
  store.saveSettings({ learning: 'en' });
  assert.equal(library.state().total, 0);
});

test('an episode finds its video under another title, and never one that only looks alike', () => {
  const at = (title: string, seconds: number) => ({ title, seconds });
  const episodes = [at('Das Leuchtturmfest', 400), at('Unsere Gartenzwerge', 500), at('Podcast über Kuchen', 600), at('Der Wanderschuh', 700), at('Alte Landkarten', 900), ...Array.from({ length: 30 }, (_, i) => at(`Podcast über Thema${'abcdefghijklmnopqrstuvwxyzäöüß'[i]}`, 1000 + i * 50))];
  const videos = [at('Alte Landkarten', 60), at('Was ist das Leuchtturmfest? | Langsames Deutsch', 395), at('Podcast über Briefmarken', 602), at('Der Wanderschuh', 200), at('Unsere Gartenzwerge - Podcast', 506)];
  assert.deepEqual(matchVideos(episodes, videos).slice(0, 5), [1, 4, null, null, null]);
});

test('an episode shows its own picture, that of its video or the cover of its podcast', async () => {
  const store = openStore(':memory:');
  store.saveSettings({ learning: 'es' });
  const named = (n: number, title: string, inside = '') => item(n, script + inside).replace('El caf\u00e9', title);
  const xml = feed(`<itunes:image href="https://example.com/cover.jpg"/>${named(1, 'Los faros antiguos')}${named(2, 'Mis zapatos rojos')}${named(3, 'La lluvia', '<itunes:image href="https://example.com/own.jpg"/>')}`);
  const box = (contentId: string, content: string) => ({ lockupViewModel: { contentId, metadata: { lockupMetadataViewModel: { title: { content } } }, badge: { text: '20:03' } } });
  const get = (async (url: string | URL | Request) => {
    if (String(url).endsWith('.rss')) return new Response(xml);
    return new Response(JSON.stringify([box('aaaaaaaaaaa', 'Los faros antiguos | Podcast'), box('bbbbbbbbbbb', 'Otra cosa')]));
  }) as typeof fetch;
  const pictures = () => store.episodes.list().map((e) => e.image);
  const library = createLibrary(store, () => fake({}).deps, { get, pause: 0 });
  library.open();
  await library.settled();
  const all = ['https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', 'https://example.com/cover.jpg', 'https://example.com/own.jpg'];
  assert.deepEqual(pictures().slice(0, 3), all);
  for await (const again of fetchList('coach', get)) store.episodes.add('coach', again, 'first');
  assert.deepEqual(pictures().slice(0, 3), all, 'the next look at the feed keeps what was found');
});

test('show videos are official YouTube ids, grouped by the show they come from', async () => {
  assert.ok(SHOW_VIDEOS.every((v) => /^[\w-]{11}$/.test(v.id) && v.page === `https://www.youtube.com/watch?v=${v.id}`));
  const store = openStore(':memory:');
  const library = createLibrary(store, () => fake({}).deps, { get: async () => { throw new Error('offline'); }, pause: 0 });
  library.open();
  await library.settled();
  assert.deepEqual(library.state().series, ['friends', 'adventure', 'peppa', 'bluey']);
  assert.equal(library.find({ source: 'shows', topic: null, series: 'friends', show: 'all', q: '', from: 0 }).total, SHOW_VIDEOS.filter((v) => v.series === 'friends').length);
  assert.equal(library.find({ source: null, topic: null, series: 'peppa', show: 'all', q: '', from: 0 }).episodes.every((e) => e.series === 'peppa'), true);
  assert.equal(library.find({ source: 'shows', topic: null, series: null, show: 'all', q: 'adventure', from: 0 }).total, SHOW_VIDEOS.filter((v) => v.series === 'adventure').length);
  const one = SHOW_VIDEOS[0]!;
  const open = library.episode(one.id, 'claude-code');
  assert.equal(open.episode.series, 'friends');
  assert.equal(open.episode.audio, null);
  store.saveSettings({ learning: 'de' });
  assert.equal(library.state().total, 0);
  assert.deepEqual(library.state().series, []);
});

test('an episode remembers what was done with it', () => {
  const store = openStore(':memory:');
  const id = 'aaaaaaaaaaa';
  store.episodes.add('bbc', [{ id, source: 'bbc', title: 'How to buy gifts', seconds: 370 }], 'last');
  store.episodes.setLines(id, linesOfText(LINES.join('\n')));
  const library = createLibrary(store, () => fake({}).deps);
  assert.deepEqual(library.yours(), [], 'only what was opened');
  store.episodes.setAt(id, 100);
  assert.deepEqual(library.yours().map((e) => [e.state, e.took]), [['started', { words: [], structures: 0, shadowed: 'no' }]]);

  assert.equal(store.enqueue([{ text: 'postpone', context: LINES[1], episode: id }, { text: 'patience' }]), 2);
  const made = store.takeQueued();
  assert.ok(made);
  assert.equal(library.record(id).words[0]?.status, 'making');
  store.setMade(made.id, card);
  store.accept([made.id]);
  assert.deepEqual(library.record(id).words.map((w) => [w.term, w.meaning, w.status]), [['postpone', 'يأجّل', 'active']]);

  const text = library.toStructures(id);
  assert.equal(library.record(id).reading, true);
  store.structures.setFound(text, { title: 'Gifts', level: 'B1', known: [], structures: [{ frame: 'It takes [something]', line: LINES[2] } as never] });
  assert.deepEqual(library.record(id).structures.map((s) => s.frame), ['It takes [something]']);

  const { length } = store.episodes.get(id).lines ?? [];
  store.episodes.addShadowed(id, 0);
  store.episodes.addShadowed(id, 0);
  assert.deepEqual([library.record(id).said, library.record(id).episode.took?.shadowed], [1, 'some'], 'the same sentence counts once');
  for (let i = 1; i < length; i++) store.episodes.addShadowed(id, i);
  assert.equal(store.episodes.shadowed(id).is, 'done');
  store.episodes.setShadowed(id, false);
  assert.equal(store.episodes.shadowed(id).is, 'some', 'the learner has the last word');
  store.episodes.setShadowed(id, true);
  assert.equal(store.episodes.shadowed(id).is, 'done');

  store.episodes.setFinished(id, true);
  assert.deepEqual([library.state().done, library.state().finished[0]?.took?.words], [1, ['postpone']]);
  store.episodes.setFinished(id, false);
  assert.equal(library.state().done, 0);
  store.remove(made.id);
  assert.deepEqual(library.record(id).words, [], 'a deleted word is gone here too');
});

test('words from before are found by the sentence they were added with', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'kiboweb-')), 'kiboweb.db');
  const before = openStore(file);
  const id = 'aaaaaaaaaaa';
  before.episodes.add('bbc', [{ id, source: 'bbc', title: 'How to buy gifts', seconds: 370 }, { id: 'bbbbbbbbbbb', source: 'bbc', title: 'Never opened', seconds: 370 }], 'last');
  for (const one of [id, 'bbbbbbbbbbb']) before.episodes.setLines(one, linesOfText(LINES.join('\n')));
  before.episodes.setAt(id, 5);
  before.enqueue([{ text: 'postpone', context: LINES[1] }, { text: 'umbrella', context: 'Take an umbrella with you.' }, { text: 'patience' }]);
  before.close();
  const old = new DatabaseSync(file);
  old.exec('DROP TABLE episode_words; DROP TABLE episode_shadow; PRAGMA user_version = 20');
  old.close();
  const store = openStore(file);
  assert.deepEqual(store.takenFrom(id).map((w) => w.term), ['postpone']);
  assert.deepEqual(store.takenFrom('bbbbbbbbbbb'), []);
  store.close();
});
