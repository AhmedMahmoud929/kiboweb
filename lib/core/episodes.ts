// What the library's sources send, read into episodes: titles, topics, descriptions and what was said.
import type { Learning } from '../languages';
import type { Chapter, Episode, EpisodeQuiz, SourceId, StoryWord, Topic } from '../contract';
import { cueText, type Cue } from './cues';
import { isFrame } from './frame';
import { lower } from './lower';
import { isFormOf, tokens } from './words';
import { cleanTranscript } from './transcript';

export type Listed = Pick<Episode, 'id' | 'source' | 'title' | 'seconds'>;

/* ---------- YouTube's lists ---------- */

/** Everything stored under a key, however deep. YouTube moves its boxes around often. */
function* under(node: unknown, key: string): Generator<unknown> {
  if (Array.isArray(node)) for (const item of node) yield* under(item, key);
  else if (node && typeof node === 'object')
    for (const [name, value] of Object.entries(node)) {
      if (name === key) yield value;
      yield* under(value, key);
    }
}
const secondsOf = (time: string) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

interface Box { contentId?: string; metadata?: { lockupMetadataViewModel?: { title?: { content?: string } } } }
/** One page of a playlist: its videos, and the tokens that may bring the next page. */
export function readPlaylist(data: unknown, source: SourceId): { videos: Listed[]; next: string[] } {
  const videos = [...under(data, 'lockupViewModel')].flatMap((node): Listed[] => {
    const box = node as Box;
    const title = box.metadata?.lockupMetadataViewModel?.title?.content;
    const time = [...under(node, 'text')].find((t): t is string => typeof t === 'string' && /^\d+(:\d\d)+$/.test(t));
    if (!title || !time || !/^[\w-]{11}$/.test(box.contentId ?? '')) return [];
    return [{ id: box.contentId ?? '', source, title: title.trim(), seconds: secondsOf(time) }];
  });
  const next = [...under(data, 'continuationCommand')].flatMap((c) => (typeof (c as { token?: unknown }).token === 'string' ? [(c as { token: string }).token] : []));
  return { videos, next };
}

/** Trailers and hour-long collections are not episodes. */
export const isEpisode = ({ source, title, seconds }: Listed): boolean =>
  source === 'bbc' ? seconds >= 180 && seconds <= 15 * 60 && !/box ?set|mega-?class/i.test(title) : seconds >= 100 && seconds <= 20 * 60;

/** The title as people say it: no emoji and no name of the series. TED-Ed puts the speaker behind it. */
export function nameOf({ source, title }: Pick<Listed, 'source' | 'title'>): { name: string; speaker: string | null } {
  if (source === 'bbc') {
    const name = title.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/(english rewind\W*)?(bbc )?6[ -]minute english/gi, '').replace(/\s+/g, ' ').replace(/^[\s\-–|:]+|[\s\-–|:]+$/g, '');
    return { name: name || title, speaker: null };
  }
  if (source !== 'teded') {
    const name = (TIDY[source]?.(title) ?? title).replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').replace(/^[\s\-–|:]+|[\s\-–|:#]+$/g, '');
    return { name: name || title, speaker: null };
  }
  const at = title.lastIndexOf(' - ');
  return at > 0 ? { name: title.slice(0, at).trim(), speaker: title.slice(at + 3).trim() } : { name: title, speaker: null };
}

/** What each podcast puts around the titles of its episodes. */
const TIDY: Partial<Record<SourceId, (title: string) => string>> = {
  listening: (t) => t.replace(/^English Listening( Practice)?\s*[-–:]\s*/i, ''),
  slowgerman: (t) => t.replace(/^(SG|Slow German)\s*#?\d+\s*:?\s*/i, '').replace(/\s*[-–]\s*SG\s*#?\d+\s*$/i, ''),
  immer: (t) => t.replace(/\s*\|[^|]*$/, '').replace(/^#?\d+\s*[-–:]\s*/, '').replace(/\s*\([ABC][12][^)]*\)$/, ''),
  escargot: (t) => t.replace(/^Easy & Slow\s*-\s*/i, '').replace(/\s*(?:[-–#]\s*)*\b(?:FREE episode|DELF|(?:French )?intermediate level|Compréhension orale|Nouvelle version)\b[\s\S]*$/i, '').replace(/\s#[^#]*$/, ''),
  coach: (t) => t.replace(/^E\d+\s*[-:.]?\s*/, '').replace(/\s*[-–|]\s*(Intermediate Spanish|Español Intermedio)[^-]*$/i, ''),
  coachplus: (t) => t.replace(/^E\d+\s*[-:.]?\s*/, '').replace(/\s*[-–|]\s*(Advanced Spanish|Español Avanzado)[^-]*$/i, ''),
  principiante: (t) => t.replace(/^#?\d+\s*[-–]\s*/, ''),
  onair: (t) => t.replace(/\s*[-–]?\s*Ep(isodio|\.)?\s*\d+\s*(\(.*?\)?)?\s*$/i, ''),
  haberler: (t) => t.replace(/\s*-\s*News in Simple Turkish\b.*$/i, ''),
  shows: (t) => t.replace(/\s*[|–-]\s*(Friends|Adventure Time(?:\s*\|\s*Cartoon Network)?|Cartoon Network|Peppa Pig.*|Bluey)\s*$/i, '').replace(/^(Peppa Pig (?:Minisodes|Stories)|Peppa Pig Official)\s*[|–:-]\s*/i, ''),
};

/* ---------- Topics ---------- */

const TOPIC_WORDS: [Topic, RegExp][] = [
  ['riddles', /\briddles?\b|\bpuzzles?\b|\blogic\b|can you (solve|figure out|outsmart|save|escape)/],
  ['language', /\b(vernacular|punctuation|comma|apostrophe|semicolon|verbs?|nouns?|pronoun\w*|etymology|says?|called|english|languages?|words?|grammar|bilingual|speak|speaking|idioms?|slang|dictionar\w+|linguist\w*|translat\w+|emojis?|names?|spelling|alphabet|vocabulary|accents?|swear\w*|tongue|conversations?)\b/],
  ['food', /\b(spaghetti|veganism|chilli|chili|hungry|hunger|fast food|barbecue|butter|eggs?|milk|honey|vanilla|potato\w*|tomato\w*|pizza|bubble tea|biscuits?|wine|beer|cake\w*|food\w*|eat\w*|diets?|cook\w*|sugar|coffee|tea|chocolate|meals?|breakfast|dinner|restaurants?|spic\w+|pepper|salt|bread|rice|noodles?|protein|snacks?|taste|vegetarian|vegan|meat|garlic|recipes?|buffets?|chef|cheese|soup|dumplings?|crisps?|kitchen|drink\w*|alcohol|fruit|apples?|menus?|flavou?r\w*)\b/],
  ['health', /\b(herpes|epidemics?|strokes?|earwax|sneez\w*|hiccups?|yawn\w*|birth\w*|aging|age|dying|death|die|poison\w*|nerves?|kidneys?|liver|stomach|eyes?|vision|glasses|injur\w*|concussion|asthma|autism|cholesterol|malaria|flu|colds?|msg|nutrition\w*|vitamins?|smoking|caffeine|tired|breath\w*|brush|health\w*|sleep\w*|disease\w*|virus\w*|vaccin\w*|cancer|doctors?|medic\w*|drugs?|hospital|pain\w*|bod(y|ies)|hearts?|blood|bacteria|exercise|diabet\w*|allerg\w*|pandemic\w*|covid\w*|coronavirus|weight|surg\w*|immune|teeth|skin|lungs?|bones?|muscles?|hormones?|antibiotics?|pregnan\w*|infection|cells?|acne|hearing|saunas?|menopause|syndrome|sick\w*|baby|babies|toilets?|poop|pee|itch)\b/],
  ['mind', /\b(mistakes|learn\w*|smil\w*|habit|decisions?|biases|bias|illusions?|intuition|meditat\w*|sad|angry|anger|trauma|addict\w*|burnout|gratitude|complaining|excited|ignor\w*|ghosting|manipulat\w*|placebo|intelligen\w*|smart\w*|genius|brains?|mind\w*|psycholog\w*|memor\w*|emotion\w*|happ(y|iness)|stress\w*|anxi\w*|fears?|phobias?|dream\w*|lonel\w*|depress\w*|disorders?|habits?|motivat\w*|attention|procrastinat\w*|bored\w*|personalit\w*|think\w*|conscious\w*|feel\w*|sadness|jealous\w*|love|heartbreak|confiden\w*|persuasi\w*|persua\w+|dyslexia|kind(ness)?|optimis\w*|study|forget|shy|introver\w*|nostalgia|psychopath\w*|rejection|laugh\w*)\b/],
  ['tech', /\b(cars?|qr|satellite\w*|gps|traffic|elevators?|3 ?d|drones?|rockets?|website|innovat\w*|video ?games?|gam(e|es|ing)|trains?|ships?|buildings?|skyscrapers?|cement|concrete|lasers?|batteries|microphone|pinball|toilet|tech\w*|computers?|internet|online|robot\w*|ai|artificial|phones?|smartphones?|apps?|social media|algorithms?|data|digital|driverless|chatbots?|3d|code|coding|hack\w*|engineer\w*|machines?|batter(y|ies)|electric\w*|nuclear|bridges?|invent\w*|metaverse|vr|virtual|screens?|bitcoin|planes?|airplanes?|material|passwords?|cyber\w*)\b/],
  ['nature', /\b(tides?|squids?|beavers?|mammals?|mole rats?|algae|storks?|gecko|rivers?|lakes?|mountains?|desert|island|earthquakes?|tsunamis?|hurricanes?|tornado\w*|lightning|northern lights|sand|ice|glaciers?|biofuels?|fossils?|cicadas?|parasit\w*|venom|biodivers\w*|ecosystem\w*|turtles?|crows?|eagles?|lions?|tigers?|worms?|coral|fung\w+|mushrooms?|flowers?|wildfires?|satellites?|heat|cold|gardens?|climate|planet\w*|environment\w*|plastics?|microplastics?|ocean\w*|sea|animals?|birds?|bees?|cats?|dogs?|whales?|sharks?|octopus\w*|elephants?|horses?|insects?|bugs?|spiders?|snakes?|frogs?|bats?|fish\w*|trees?|plants?|forests?|weather|rain\w*|water|energy|pollution|earth\w*|volcano\w*|species|evolution|nature|natural|wild\w*|pets?|mosquito\w*|butterfl\w*|dinosaurs?|extinct\w*|recycl\w*|carbon|heatwaves?|creatures?|penguins?|ants?|monkeys?|chimps?|farm\w*|soil|aircon|air conditioning|cows?|rhinos?|jellyfish|sloths?|bears?|wolves|wolf|hibernat\w*)\b/],
  ['science', /\b(acids?|bases|gas|boyle|avogadro|cern|matri(x|ces)|multiply|equations?|algebra|calculus|teleport\w*|telekinesis|superpowers?|paradox|dichotomy|dimension\w*|electrons?|molecul\w*|chromosomes?|epigenetics|relativity|einstein|newton\S*|dark matter|comets?|asteroids?|nasa|pi|primes?|triangles?|circles?|force|mass|liquids?|neon|radio\w*|weigh\w*|cosmic|big bang|nanoscale|microscop\w*|scien\w*|physics|space|universe|galax\w*|stars?|moon|mars|sun|solar|black holes?|atoms?|gravity|light|quantum|chemi\w*|math\w*|numbers?|infinity|experiment\w*|genes?|genetic\w*|dna|astronaut\w*|time|energy|theor(y|em)|geometry|particles?|telescopes?|temperature|elements?|planets?|aliens?|magnets?|speed|fractions?|statistics|probability|nobel|snowflakes?)\b/],
  ['money', /\b(coca-cola|consumption|nonprofits?|counterfeit|poverty|bail|econom\w+|invest\w*|taxes|tax|wealth\w*|afford|retail|housework|productiv\w*|entrepreneur\w*|interview|negotiat\w*|stock|money|work\w*|jobs?|business\w*|econom\w*|compan(y|ies)|market\w*|office\w*|boss\w*|debt|rich|billionaires?|bank\w*|shopping|buy\w*|prices?|gold|trade|pay\w*|unemployment|advertis\w*|industry|sell\w*|credit|spend\w*|cost\w*|career\w*|stores?|inflation|greed|tips?|leader\w*|presentation|present your)\b/],
  ['history', /\b(famine|south pole|titanic|nazis?|world war|civil war|columbus|trial|spartans?|rome|aztecs?|incas?|maya\w*|silk road|cold war|berlin wall|egyptian|persian|byzantine|rosetta|assassin\w*|treaty|explorer\w*|expedition|president\w*|witch\w*|histor\w*|ancient|war\w*|empires?|kings?|queens?|centur(y|ies)|roman\w*|egypt\w*|greek|greece|pharaohs?|medieval|revolution\w*|civili[sz]ations?|emperors?|vikings?|samurai|ottoman|mongol\w*|pyramids?|colon\w*|slave\w*|dynasty|day in the life|museums?|archaeolog\w*|christmas|pirates?|knights?|rise and fall|cleopatra|napoleon|genghis|jubilee)\b/],
  ['arts', /\b(rhetoric|orwellian|machiavellian|tragedies|tragedy|trailer|animat\w*|cinema|guitar|piano|jazz|hip.hop|rhythm|melod\w*|beauty|beautiful|kafka\w*|dickens|austen|hamlet|macbeth|epic|hero(es)?|dragons?|vampires?|zombies?|ghosts?|folktale\w*|odyssey|iliad|creativ\w*|draw\w*|poet\w*|playwright|character|art|arts|artists?|artistic|music\w*|songs?|songwriting|books?|poe(m|ms|t|try)|stor(y|ies)|myth\w*|films?|movies?|danc\w*|paint\w*|theatre|theater|novels?|liter\w*|shakespeare|legend\w*|gods?|goddess\w*|read\w*|librar\w*|writ(e|er|ing)|design\w*|fashion|architect\w*|symphon\w*|opera|comics?|photograph\w*|tale|monsters?|hercules|zeus|festival\w*)\b/],
  ['people', /\b(people|person|famil(y|ies)|friend\w*|dating|marri\w*|marriage|divorce|parents?|child\w*|kids?|mothers?|mums?|fathers?|sisters?|brothers?|twins?|women|woman|men|man|girls?|boys?|gender|teenage\w*|gen z|generations?|millennials|toddlers?|schools?|teach\w*|students?|classroom|politic\w*|politeness|democra\w*|government\w*|vot(e|ing)|elections?|laws?|rights?|racism|sexism|refugees?|migrat\w*|societ\w*|communit\w*|cultur\w*|tradition\w*|religio\w*|gifts?|parties|party|sports?|football\w*|olympic\w*|games|world cup|swimming|cycling|travel\w*|touris\w*|cit(y|ies)|citizen|homes?|house|neighbou?rs?|celebrat\w*|sorry|polite\w*|social|influencers?|crime|prison|police|justice|peace|freedom|privacy|fans|underdog|disab\w*|lifestyle|census|bucket list|sumo|diving|lie|lies|lying)\b/],
];
/** What an episode is about. The title says it best; the description helps when the title says nothing. Null when neither does. */
export function topicOf(title: string, about = ''): Topic | null {
  for (const text of [title, about].map((t) => t.toLowerCase())) {
    const found = TOPIC_WORDS.find(([, words]) => words.test(text));
    if (found) return found[0];
  }
  return null;
}

/* ---------- The BBC's podcast feed: descriptions and the page with the transcript ---------- */

export interface FeedItem { title: string; about: string; page: string | null; at: number }
const entities: Record<string, string> = { agrave: 'à', aacute: 'á', acirc: 'â', auml: 'ä', ccedil: 'ç', egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë', igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï', ntilde: 'ñ', ograve: 'ò', oacute: 'ó', ocirc: 'ô', ouml: 'ö', oelig: 'œ', ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü', szlig: 'ß', laquo: '«', raquo: '»', iquest: '¿', iexcl: '¡', bdquo: '„', sbquo: '‚', euro: '€', deg: '°', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', pound: '£' };
export const decode = (text: string) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : entities[name?.toLowerCase() ?? ''] ?? all);
export const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

export function readFeed(xml: string): FeedItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item = '']) => {
    const field = (name: string) => new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item)?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, '') ?? '';
    const title = plain(field('title'));
    const description = decode(field('description'));
    const first = plain(/<p>([\s\S]*?)<\/p>/.exec(description)?.[1] ?? description).replace(/\s*(TRANSCRIPT|FIND)\b[\s\S]*$/, '');
    const page = /https:\/\/www\.bbc\.co\.uk\/learningenglish\/english\/features\/6-minute-english[\w-]*\/ep-\d+/.exec(description)?.[0] ?? null;
    const at = Date.parse(field('pubDate'));
    return title && Number.isFinite(at) ? [{ title, about: first.slice(0, 400), page, at }] : [];
  });
}

const SMALL = new Set('the and are you your what why how can for with our does did will should from this that who'.split(' '));
const telling = (title: string) => new Set(tokens(title).filter((w) => w.length > 2 && !SMALL.has(w)));
/** The same episode often has one title in the podcast and another on YouTube. Both come out in the same order, so the ones in between are matched by their place. */
export function matchFeed(titles: string[], feed: FeedItem[]): (FeedItem | null)[] {
  const words = feed.map((f) => telling(f.title));
  const taken = new Set<number>();
  const places = titles.map((title) => {
    const mine = telling(title);
    let best = { at: -1, score: 0.49 };
    words.forEach((theirs, at) => {
      if (taken.has(at)) return;
      const same = [...mine].filter((w) => theirs.has(w)).length;
      const score = same / (new Set([...mine, ...theirs]).size || 1);
      if (score > best.score) best = { at, score };
    });
    if (best.at >= 0) taken.add(best.at);
    return best.at;
  });
  places.forEach((place, i) => {
    if (place >= 0) return;
    const before = i === 0 ? -1 : places[i - 1] ?? -2;
    let end = i;
    while (end < places.length && (places[end] ?? -1) < 0) end++;
    // As many without a match here as in the feed: they are the same ones.
    if ((i === 0 || before >= 0) && end < places.length && (places[end] ?? 0) - before - 1 === end - i) for (let k = i; k < end; k++) places[k] = before + 1 + k - i;
  });
  return places.map((p) => feed[p] ?? null);
}

/* ---------- What was said ---------- */

const ENDS = /[.?!…]["”’')\]]*$/;
const LONG = 240;
/** Captions are cut to fit the screen. Here each line is a whole sentence, so that a tapped word has its sentence. */
export function linesOf(cues: Cue[]): Cue[] {
  // Automatic captions have no full stops: there, a few captions make a line.
  const punctuated = cues.filter((c) => ENDS.test(c.text)).length * 12 >= cues.length;
  const lines: Cue[] = [];
  let open: Cue | null = null;
  const close = () => { if (open) lines.push(open); open = null; };
  for (const { from, to, text } of cues) {
    const said = text.replace(/\s+/g, ' ').replaceAll('*', '').trim();
    if (!said) continue;
    const now: Cue = open ? { from: (open as Cue).from, to, text: `${(open as Cue).text} ${said}` } : { from, to, text: said };
    open = now;
    if (punctuated ? ENDS.test(said) || now.text.length > LONG : now.text.length > 90) close();
  }
  close();
  return lines;
}

/** A transcript without times becomes lines too; `from` is then the same for all. */
export function linesOfText(text: string): Cue[] {
  return cleanTranscript(text).split(/\n+/).map((t) => t.replace(/\s+/g, ' ').replaceAll('*', '').trim()).filter(Boolean).map((t) => ({ from: 0, to: 0, text: t }));
}

/** The transcript on an episode's page of BBC Learning English: what stands between its heading and the end of the article. */
export function readPage(html: string): string {
  const text = decode(html
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|section|article)>/gi, '\n')
    .replace(/<[^>]*>/g, ''));
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const start = lines.reduce((found, line, i) => (/^transcript\b/i.test(line) && line.length < 40 ? i + 1 : /not a word-for-word transcript/i.test(line) ? i + 1 : found), -1);
  if (start < 0) return '';
  const rest = lines.slice(start).filter((l) => !/not a word-for-word transcript/i.test(l));
  const end = rest.findIndex((l) => /^(latest|more|end of|next|downloads?|download pdf|related|back to top|learn more|vocabulary|try the|quiz|worksheet|subscribe|you may also like)\b/i.test(l) && l.length < 60);
  const said = end > 0 ? rest.slice(0, end) : rest;
  // A name on its own line belongs to what follows.
  const joined: string[] = [];
  said.forEach((line, i) => {
    const before = said[i - 1];
    if (before && isSpeaker(before)) joined.push(`${before.replace(/:$/, '')}: ${line}`);
    else if (!isSpeaker(line) || i === said.length - 1) joined.push(line);
  });
  return joined.join('\n');
}
const isSpeaker = (line: string) => line.length < 30 && !/[.?!,]$/.test(line) && line.split(' ').length <= 3 && /^\p{Lu}/u.test(line);

/** Where TED keeps the transcript of a talk: the speaker and the title, spelled in the ways it uses. */
export function tedNames(title: string): string[] {
  const { name, speaker } = nameOf({ source: 'teded', title });
  const spell = (text: string, apostrophe: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’‘]/g, apostrophe).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const people = speaker ? [speaker, speaker.replace(/\b\p{Lu}\.\s*/gu, ''), speaker.split(/ (?:and|&) /)[0] ?? speaker] : [];
  return [...new Set([...people, 'ted ed'].flatMap((who) => ['_', ''].map((mark) => `${spell(who, mark)}_${spell(name, mark)}`)))];
}

interface Spoken { data?: { translation?: { paragraphs?: { cues?: { text?: string; time?: number }[] }[] } | null } }
/** The transcript of a talk as TED sends it. Its times are those of the video on YouTube. */
export function readTed(data: unknown): Cue[] {
  const cues = ((data as Spoken).data?.translation?.paragraphs ?? []).flatMap((p) => p.cues ?? []).filter((c) => c.text?.trim() && Number.isFinite(c.time));
  return cues.map((c, i) => {
    const from = (c.time ?? 0) / 1000;
    return { from, to: Math.min((cues[i + 1]?.time ?? Infinity) / 1000, from + 12), text: cleanTranscript(c.text ?? '').replace(/\s+/g, ' ') };
  }).filter((c) => c.text);
}

/* ---------- The learner's words in it ---------- */

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
/** Said around a word when it is learned, and not always with it. */
const AROUND: Record<Learning, ReadonlySet<string>> = {
  en: new Set(['a', 'an', 'the', 'to', 'someone', 'something', "one's"]), de: new Set(['der', 'die', 'das', 'ein', 'eine', 'sich', 'jemanden', 'jemandem', 'etwas']),
  fr: new Set(['le', 'la', 'les', 'un', 'une', 'se', "s'", 'quelqu’un', 'quelque', 'chose']), es: new Set(['el', 'la', 'los', 'las', 'un', 'una', 'alguien', 'algo']), it: new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'qualcuno', 'qualcosa']),
  tr: new Set(['bir', 'biri', 'birini', 'birine', 'birinden', 'birisi', 'şey', 'şeyi', 'şeye', 'şeyden']),
};
const essence = (term: string, learning: Learning) => tokens(term.replace(/^(l|s)['’]/i, '')).filter((w) => !AROUND[learning].has(w));

/** The places in a text where a term is used, in any of its forms. All words of a phrase have to be there, in order. */
export function placesOf(text: string, term: string, learning: Learning): [number, number][] {
  const wanted = isFrame(term) ? [] : essence(term, learning);
  if (!wanted.length) return [];
  const words = [...text.matchAll(WORD)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: lower(m[0]).replaceAll('’', "'") }));
  return words.flatMap((w, i): [number, number][] => (wanted.every((part, k) => isFormOf(words[i + k]?.word ?? '', part, learning)) ? [[w.at, words[i + wanted.length - 1]?.end ?? w.end]] : []));
}

/** Of these words, the ones that are said in the episode. */
export function metIn<T extends { term: string }>(said: string, words: T[], learning: Learning): T[] {
  // One look at the first letters spares most of the comparing.
  const starts = new Set(tokens(said).map((w) => w.slice(0, 1)));
  return words.filter((w) => starts.has(essence(w.term, learning)[0]?.slice(0, 1) ?? '') && placesOf(said, w.term, learning).length > 0);
}

/** Puts asterisks around these words. */
export function marked(text: string, terms: string[], learning: Learning): string {
  const places = terms.flatMap((t) => placesOf(text, t, learning)).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let out = '';
  let from = 0;
  for (const [start, end] of places) {
    if (start < from) continue;
    out += `${text.slice(from, start)}*${text.slice(start, end)}*`;
    from = end;
  }
  return out + text.slice(from);
}

/** The questions of an episode in the form stories have them. Words the learner is learning come first in the gaps. */
export function askedAs(title: string, lines: Cue[], quiz: EpisodeQuiz, mine: StoryWord[], learning: Learning): Chapter {
  const words = [...mine, ...quiz.words.filter((w) => !mine.some((m) => m.term.toLowerCase() === w.term.toLowerCase())).map((w): StoryWord => ({ cardId: null, term: w.term, gloss: w.gloss, native: w.native }))];
  const terms = words.map((w) => w.term);
  return { heading: title, teaser: title, paragraphs: lines.map((l) => marked(l.text, terms, learning)), words, choices: quiz.choices, events: quiz.events, talk: quiz.talk };
}

export const saidIn = (lines: Cue[]): string => cueText(lines);
