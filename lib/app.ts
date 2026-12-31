// Puts the pieces together once for the whole server.
import { join } from 'node:path';
import { z } from 'zod';
import { folderOf } from './accounts';
import { ANTIGRAVITY, createAntigravity } from './ai/antigravity';
import { createAnthropic, createChat, isKeyAccepted, listModels } from './ai/api';
import { CLAUDE_CODE, createClaudeCode } from './ai/claude-code';
import { CODEX, createCodex } from './ai/codex';
import { createGrok, GROK } from './ai/grok';
import { hasProgram } from './ai/program';
import { JOBS, PROVIDERS, type Batch, type Job, type JobSetting, type ProviderId } from './contract';
import type { AiCall, AiResult, Deps, Photos, Provider } from './core/deps';
import { AppError, isAppError } from './core/errors';
import { lookupCall } from './core/lookup';
import { createCommons, createOpenverse, createPexels, createPixabay, previewWith } from './core/photo-sources';
import { DATA_DIR, publicAddress } from './hosted';
import { LEARNING_INFO } from './languages';
import { createBackup } from './backup';
import { createLanguages } from './languages-kept';
import { createFacts } from './facts';
import { createLibrary } from './library';
import { createMaker } from './maker';
import { photoFiles } from './photo-files';
import { createMomentPictures } from './moment-pictures';
import { createPhotoFinder } from './photo-finder';
import { defaultsFor, KEYS, problemOf, PROVIDER_INFO, type KeyName, type KeyState, type Model, type Problem } from './providers';
import { createScenes } from './scenes';
import { createRefresher } from './refresher';
import { publicFetch } from './public-fetch';
import { signedIn } from './session';
import { createNotes } from './notes';
import { openStore } from './store';
import { createStories } from './stories';
import { createCovers } from './story-covers';
import { createStructures } from './structures';
import { createStudio } from './studio';
import { createTalks } from './talks';

/** Finding photos costs nothing, so those keys of the server may serve every account. */
const PHOTO_KEYS: ReadonlySet<KeyName> = new Set(['PIXABAY_API_KEY', 'PEXELS_API_KEY']);

export type TestResult = { ok: true; seconds: number; reply: string } | ({ ok: false; seconds: number } & Problem);

/** Everything of one learner. `hosted`: on a server, where the programs and the AI keys of whoever runs it are not for the accounts. */
function create(dataDir: string, hosted: boolean) {
  const store = openStore(join(dataDir, 'kiboweb.db'));
  const backup = createBackup(store, dataDir);
  const notes = createNotes(store, dataDir);
  /** For addresses that a learner or a copy brings. On a server they can't lead into its own network. */
  const outside = hosted ? publicFetch : fetch;
  const files = photoFiles(join(dataDir, 'photos'), outside);
  const inEnv = (name: KeyName) => (hosted && !PHOTO_KEYS.has(name) ? undefined : process.env[name]?.trim() || undefined);
  const keyOf = (name: KeyName) => inEnv(name) ?? store.savedKey(name) ?? '';

  const here = { env: process.env };
  const claudeCode = createClaudeCode(here);
  const programs = { codex: createCodex(here), grok: createGrok(here), antigravity: createAntigravity(here) };
  const chat = (service: 'openai' | 'gemini' | 'xai' | 'openrouter', key: KeyName) => () => createChat(service, { apiKey: needKey(key) });
  const providers: Record<ProviderId, () => Provider> = {
    'claude-code': () => claudeCode,
    anthropic: () => createAnthropic({ apiKey: needKey('ANTHROPIC_API_KEY') }),
    codex: () => programs.codex.ask,
    grok: () => programs.grok.ask,
    antigravity: () => programs.antigravity.ask,
    openai: chat('openai', 'OPENAI_API_KEY'),
    gemini: chat('gemini', 'GEMINI_API_KEY'),
    xai: chat('xai', 'XAI_API_KEY'),
    openrouter: chat('openrouter', 'OPENROUTER_API_KEY'),
  };
  function needKey(name: KeyName): string {
    const key = keyOf(name);
    if (!key) throw new AppError('unavailable', `${name} is not set`, 'no_key');
    return key;
  }
  /** The sites with a key come first. Without one, the free collections do the work alone. */
  const photoSites = (): Pick<Deps, 'photos' | 'morePhotos'> => {
    const pixabay = keyOf('PIXABAY_API_KEY');
    const pexels = keyOf('PEXELS_API_KEY');
    const keyed: Photos[] = [...(pixabay ? [createPixabay(pixabay)] : []), ...(pexels ? [createPexels(pexels)] : [])];
    return keyed.length ? { photos: keyed, morePhotos: [createCommons(), createOpenverse()] } : { photos: [createCommons()], morePhotos: [createOpenverse()] };
  };

  const offered = (p: ProviderId) => !hosted || PROVIDER_INFO[p].kind === 'key';
  /** On a server a job that a program did, by default or in a copy from someone's computer, goes to the free service. */
  const settle = () => {
    const { jobs } = store.settings();
    if (JOBS.every((job) => offered(jobs[job].provider))) return;
    const free = defaultsFor('gemini', null);
    store.saveSettings({ jobs: Object.fromEntries(JOBS.map((job) => [job, offered(jobs[job].provider) ? jobs[job] : { provider: 'gemini', model: free[job] }])) as Record<Job, JobSetting> });
  };
  settle();
  const call = async (setting: JobSetting, request: AiCall): Promise<AiResult> => {
    if (!offered(setting.provider)) throw new AppError('unavailable', 'This provider only works on your own computer.', 'not_installed');
    const result = await providers[setting.provider]()(request, setting.model);
    // What a program reports as its cost is not paid: the plan covers it.
    const cost = PROVIDER_INFO[setting.provider].kind === 'key' ? result.costUsd ?? null : null;
    store.addUsage({ provider: setting.provider, model: setting.model, tool: request.toolName, input: result.inputTokens, output: result.outputTokens, cost });
    return result;
  };
  const deps = (): Deps => {
    const { jobs } = store.settings();
    return {
      ai: (request) => call(jobs[request.job], request),
      sees: (job) => PROVIDER_INFO[jobs[job].provider].sees,
      ...photoSites(),
      preview: previewWith(outside),
      savePhoto: files.saveFrom,
      saveDrawing: files.saveDrawing,
      getPhotoSearch: store.getPhotoSearch,
      putPhotoSearch: store.putPhotoSearch,
      now: Date.now,
    };
  };
  const scenes = createScenes(store, deps);
  scenes.start();
  const finder = createPhotoFinder(store, deps, scenes.start);
  finder.start();
  const maker = createMaker(store, deps, Date.now, finder.start);
  maker.start();
  const structures = createStructures(store, deps);
  structures.start();
  const covers = createCovers(store, deps);
  covers.start();
  const stories = createStories(store, deps, covers);
  const talks = createTalks(store, deps);
  const library = createLibrary(store, deps, { outside });
  const studio = createStudio(store, dataDir, { savePhoto: files.saveFrom });
  const pictures = createMomentPictures(store, deps, scenes.start);
  pictures.start();
  const refresher = createRefresher(store, deps, pictures.start);
  createFacts(store, deps).start();
  refresher.start();

  return {
    backup: { ...backup, bring: (zip: Buffer) => { const before = backup.bring(zip); settle(); return before; } },
    languages: createLanguages(store, backup, dataDir),
    store, files, deps, maker, finder, structures, stories, talks, library, studio, refresher, pictures,
    batch(): Batch {
      const { write, photo } = store.settings().jobs;
      const batch = maker.batch(write.provider);
      const cards = batch.cards.map((c) => (finder.isLooking(c.id) ? { ...c, stage: 'photo' as const } : c));
      return { ...batch, cards, photos: finder.state(photo.provider), fresh: store.fresh(), notes: notes.list() };
    },
    /** Gets the AI ready to explain a word, when it is one that takes long to start. Asks nothing. */
    readyForWords() {
      const { jobs, learning, native, level } = store.settings();
      if (jobs.check.provider === 'codex' && offered('codex')) programs.codex.prepare(lookupCall({ learning, native }, level), jobs.check.model);
    },
    /** Which services can be used right now, without asking them anything. */
    installed: (): Record<ProviderId, boolean> => {
      const specs = { 'claude-code': CLAUDE_CODE, codex: CODEX, grok: GROK, antigravity: ANTIGRAVITY };
      return Object.fromEntries(PROVIDERS.map((p) => [p, !(p in specs) || (offered(p) && hasProgram(specs[p as keyof typeof specs], process.env))])) as Record<ProviderId, boolean>;
    },
    /** Where each key comes from and its last characters; its value never leaves the server. */
    keys: () => Object.fromEntries(KEYS.map((name) => [name, { from: inEnv(name) ? 'env' : store.savedKey(name) ? 'saved' : null, last4: keyOf(name).slice(-4) }])) as Record<KeyName, KeyState>,
    async saveKey(name: KeyName, key: string) {
      if (inEnv(name)) throw new AppError('bad_request', 'This key is set in the .env file. Change it there.');
      const service = PROVIDERS.find((p) => PROVIDER_INFO[p].key === name);
      const accepted = !key || (service ? await isKeyAccepted(service as Parameters<typeof isKeyAccepted>[0], key) : await (name === 'PEXELS_API_KEY' ? createPexels(key) : createPixabay(key)).search('cat').then(() => true, (e: unknown) => !(isAppError(e) && e.reason === 'bad_key')));
      const called = service ? PROVIDER_INFO[service].short : name === 'PEXELS_API_KEY' ? 'Pexels' : 'Pixabay';
      if (!accepted) throw new AppError('bad_request', `${called} refused this key. Copy it again from your ${called} account.`, 'bad_key');
      store.saveKey(name, key);
    },
    async models(provider: ProviderId): Promise<{ models: Model[]; defaults: Record<Job, string> }> {
      const { key, models: known } = PROVIDER_INFO[provider];
      const listed = provider === 'claude-code' || !offered(provider) ? null
        : provider in programs ? await programs[provider as keyof typeof programs].models().catch(() => null)
        : await listModels(provider as Parameters<typeof listModels>[0], key ? keyOf(key) : '');
      return { models: listed?.length ? listed : known, defaults: defaultsFor(provider, listed) };
    },
    /** The Test button: one tiny real call. */
    async test(setting: JobSetting): Promise<TestResult> {
      const started = performance.now();
      const seconds = () => Math.round((performance.now() - started) / 100) / 10;
      try {
        const { name, examples } = LEARNING_INFO[store.settings().learning];
        const Reply = z.object({ sentence: z.string().min(1).max(200) });
        const { data } = await call(setting, {
          job: 'photo', system: `You write example sentences for people who learn ${name}.`, content: [{ type: 'text', text: `Write one short everyday sentence in ${name} that uses the word "${examples[0]}".` }],
          toolName: 'reply', schema: Reply, maxTokens: 300, urgent: true, signal: AbortSignal.timeout(60_000),
        });
        const reply = Reply.safeParse(data);
        if (!reply.success) return { ok: false, seconds: seconds(), ...problemOf('bad_reply', setting.provider) };
        return { ok: true, seconds: seconds(), reply: reply.data.sentence };
      } catch (error) {
        if (!isAppError(error)) throw error;
        return { ok: false, seconds: seconds(), ...problemOf(error.reason, setting.provider) };
      }
    },
  };
}

export type App = ReturnType<typeof create>;

// Each route is a separate bundle, and development reloads modules: one copy has to serve them all.
const shared = globalThis as typeof globalThis & { kiboweb?: Map<string, App> };
const open = (dataDir: string, hosted: boolean): App => {
  const all = (shared.kiboweb ??= new Map());
  const there = all.get(dataDir) ?? create(dataDir, hosted);
  all.set(dataDir, there);
  return there;
};
/** Everything of the person who asks. On one's own computer that is always the same one; on a server, the account that is signed in. */
export async function app(): Promise<App> {
  if (!publicAddress()) return open(DATA_DIR, false);
  const account = await signedIn();
  if (!account) throw new AppError('signed_out', 'Sign in again.');
  return open(folderOf(DATA_DIR, account), true);
}
