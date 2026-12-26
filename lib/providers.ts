// What the pages and the server both need to know about each AI service.
import type { Job, ProviderId } from './contract';
import type { Reason } from './core/errors';

export const KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'XAI_API_KEY', 'OPENROUTER_API_KEY', 'PIXABAY_API_KEY', 'PEXELS_API_KEY'] as const;
export type KeyName = (typeof KEYS)[number];
export interface KeyState { from: 'saved' | 'env' | null; last4: string }

export interface Model { id: string; name: string }
interface Common {
  /** In a list of providers. */
  name: string;
  /** In a sentence. */
  short: string;
  /** Shown until the service itself is asked for its list. */
  models: Model[];
  defaults: Record<Job, string>;
  /** Used when the default is not on offer: the newest of a strong family, and of a fast one. */
  families: [strong: RegExp, fast: RegExp];
  /** Whether it can look at photos. */
  sees: boolean;
  /** What it costs, in a list. Without numbers: the services change them often. */
  tag: string;
  /** All of KiboWeb works with it without paying. */
  free?: true;
  /** What it costs, in a sentence or two. */
  about: string;
}
/** Installed on this computer and signed in with the learner's own account. */
interface ProgramInfo extends Common { kind: 'program'; key: null; signIn: string; pathVar: string; site: string }
/** Reached with a key. */
interface KeyInfo extends Common { kind: 'key'; key: KeyName; /** Where a key is made. */ site: string }
export type ProviderInfo = ProgramInfo | KeyInfo;

const each = (strong: string, fast = strong): Record<Job, string> => ({ write: strong, check: strong, photo: fast });

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  'claude-code': {
    kind: 'program', name: 'Claude Code', short: 'Claude Code', key: null, signIn: 'claude', pathVar: 'CLAUDE_PATH', site: 'https://claude.com/claude-code', sees: true,
    tag: 'Subscription', about: 'Part of Claude’s paid plans, from Pro up.',
    models: [{ id: 'sonnet', name: 'Sonnet' }, { id: 'opus', name: 'Opus' }, { id: 'haiku', name: 'Haiku' }],
    defaults: each('sonnet', 'haiku'), families: [/sonnet/, /haiku/],
  },
  codex: {
    kind: 'program', name: 'Codex', short: 'Codex', key: null, signIn: 'codex login', pathVar: 'CODEX_PATH', site: 'https://developers.openai.com/codex', sees: true,
    tag: 'Subscription', about: 'Part of ChatGPT’s paid plans, from Plus up. The free plan has a little Codex too, but it may not work here.',
    models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' }, { id: 'gpt-6-luna', name: 'GPT-6-Luna' }],
    defaults: each('gpt-6.2-sol', 'gpt-6-luna'), families: [/^gpt-[\d.]+-sol/, /^gpt-[\d.]+-luna/],
  },
  grok: {
    kind: 'program', name: 'Grok Build', short: 'Grok Build', key: null, signIn: 'grok login', pathVar: 'GROK_PATH', site: 'https://x.ai/cli', sees: false,
    tag: 'A little free', about: 'A free account gets a small amount that runs out quickly. A paid Grok plan gives more.',
    models: [{ id: 'grok-4.6', name: 'Grok 4.6' }, { id: 'grok-4.5', name: 'Grok 4.5' }],
    defaults: each('grok-4.6'), families: [/^grok-\d/, /^grok-\d/],
  },
  antigravity: {
    kind: 'program', name: 'Antigravity', short: 'Antigravity', key: null, signIn: 'agy', pathVar: 'ANTIGRAVITY_PATH', site: 'https://antigravity.google', sees: false,
    tag: 'Free', free: true, about: 'Works with a free Google account. The free amount fills up again every week.',
    models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }],
    defaults: each('gemini-3.8-flash'), families: [/^gemini-[\d.]+-flash/, /^gemini-[\d.]+-flash/],
  },
  anthropic: {
    kind: 'key', name: 'Anthropic API', short: 'Anthropic', key: 'ANTHROPIC_API_KEY', site: 'https://platform.claude.com/settings/keys', sees: true,
    tag: 'Pay as you go', about: 'Paid by use. A Claude subscription doesn’t cover it.',
    models: [{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' }, { id: 'claude-opus-5-6', name: 'Claude Opus 5.6' }, { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }],
    defaults: each('claude-sonnet-5-6', 'claude-haiku-5-5'), families: [/claude.*sonnet/, /claude.*haiku/],
  },
  openai: {
    kind: 'key', name: 'OpenAI API', short: 'OpenAI', key: 'OPENAI_API_KEY', site: 'https://platform.openai.com/api-keys', sees: true,
    tag: 'Pay as you go', about: 'Paid by use. A ChatGPT subscription doesn’t cover it.',
    models: [{ id: 'gpt-6.2-sol', name: 'gpt-6.2-sol' }, { id: 'gpt-6-luna', name: 'gpt-6-luna' }],
    defaults: each('gpt-6.2-sol', 'gpt-6-luna'), families: [/^gpt-[\d.]+-sol$/, /^gpt-[\d.]+-luna$/],
  },
  gemini: {
    kind: 'key', name: 'Gemini API', short: 'Gemini', key: 'GEMINI_API_KEY', site: 'https://aistudio.google.com/apikey', sees: true,
    tag: 'Free', free: true, about: 'Free with a Google account, up to a number of requests a day. On the free plan Google may use what you send, such as your sentences, to improve its products.',
    models: [{ id: 'gemini-3.5-flash-lite', name: 'gemini-3.5-flash-lite' }, { id: 'gemini-3.8-flash', name: 'gemini-3.8-flash' }],
    // The free plan answers Flash about 20 times a day, which is a few cards, and Flash-Lite about 500 times (read by users in autumn 2026; Google shows it only in the account).
    defaults: each('gemini-3.5-flash-lite'), families: [/^gemini-[\d.]+-flash-lite$/, /^gemini-[\d.]+-flash-lite$/],
  },
  xai: {
    kind: 'key', name: 'xAI API', short: 'xAI', key: 'XAI_API_KEY', site: 'https://console.x.ai', sees: true,
    tag: 'Pay as you go', about: 'Paid by use. A Grok subscription doesn’t cover it.',
    models: [{ id: 'grok-4.6', name: 'grok-4.6' }],
    defaults: each('grok-4.6'), families: [/^grok-[\d.]+$/, /^grok-[\d.]+$/],
  },
  openrouter: {
    kind: 'key', name: 'OpenRouter API', short: 'OpenRouter', key: 'OPENROUTER_API_KEY', site: 'https://openrouter.ai/settings/keys', sees: true,
    tag: 'A few free models', about: 'Paid by use. A few models are free, for a small number of requests a day.',
    models: [{ id: 'openrouter/auto', name: 'Auto' }],
    defaults: each('openrouter/auto'), families: [/claude.*sonnet/, /claude.*haiku/],
  },
};

/** OpenRouter's free models, and its own choice among them. */
export const isFreeRoute = (model: string) => model.endsWith(':free') || model === 'openrouter/free';

/** What to know about a model before choosing it, when there is something. */
export function warningOf(provider: ProviderId, model: string): string | null {
  if (provider === 'gemini' && !/flash-lite/.test(model)) return 'On Gemini’s free plan this model answers only a few times a day, or not at all. Flash-Lite models answer far more often.';
  if (provider === 'openrouter' && isFreeRoute(model)) return 'Free models answer only a few times a day, and whoever runs them may keep what you send.';
  return null;
}

/** The best start for each job among the models on offer. */
export function defaultsFor(provider: ProviderId, listed: Model[] | null): Record<Job, string> {
  const { defaults, families: [strong, fast] } = PROVIDER_INFO[provider];
  if (!listed?.length) return defaults;
  const newest = (family: RegExp) => listed.map((m) => m.id).filter((id) => family.test(id)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
  const choose = (job: Job, family: RegExp) =>
    // OpenRouter's own choice of model is only a last resort.
    (provider !== 'openrouter' && listed.some((m) => m.id === defaults[job]) ? defaults[job] : newest(family) ?? (provider === 'openrouter' ? defaults[job] : listed[0]?.id ?? defaults[job]));
  return { write: choose('write', strong), check: choose('check', strong), photo: choose('photo', fast) };
}

export interface Problem { title: string; fix: string }

/** Says what happened and what to do about it. Text between backticks is something to type. */
export function problemOf(reason: Reason | undefined, provider: ProviderId): Problem {
  const info = PROVIDER_INFO[provider];
  const { short: name } = info;
  switch (reason) {
    case 'not_installed': return { title: `${name} wasn’t found on this computer.`, fix: info.kind === 'program' ? `Install it from ${new URL(info.site).host}, or set ${info.pathVar} in the .env file to where it is.` : 'Choose another provider.' };
    case 'signed_out': return { title: `${name} isn’t signed in.`, fix: info.kind === 'program' ? `Open a terminal, run \`${info.signIn}\`, sign in, then test again.` : 'Save the key again under Keys in Settings.' };
    case 'no_key': return { title: `There is no ${name} key yet.`, fix: 'Add it under Keys in Settings, then try again.' };
    case 'bad_key': return { title: `${name} refused the key.`, fix: 'Copy it again from your account and save it under Keys in Settings.' };
    case 'limit': return {
      title: `${name} says you reached a limit.`,
      fix: provider === 'gemini' ? 'Wait a minute, then try again. If it keeps happening, choose a Flash-Lite model in Settings.'
        : provider === 'openrouter' ? 'Check the credit in your account, or choose a free model in Settings.'
        : info.kind === 'key' ? 'Check the credit in your account, or choose another provider.' : 'Wait until your plan resets, or choose another provider.',
    };
    case 'day': return { title: `Today’s free ${name} requests are used up.`, fix: `They come back within a day. Until then you can listen in the Library, look through My words, and compare your reviews yourself.${provider === 'gemini' ? ' Each Gemini model has its own number, so another Flash-Lite model may still answer.' : ''}` };
    case 'not_free': return { title: `This ${name} model isn’t in the free plan.`, fix: 'Choose a Flash-Lite model in Settings, or turn on billing in Google AI Studio.' };
    case 'timeout': return { title: `${name} didn’t answer in time.`, fix: 'Try again. If it keeps happening, choose a faster model.' };
    case 'offline': return { title: `${name} couldn’t be reached.`, fix: 'Check your internet connection, then try again.' };
    case 'bad_reply': return { title: `${name} answered, but the reply couldn’t be read.`, fix: 'Try again, or choose a stronger model.' };
    default: return { title: `${name} stopped with an error.`, fix: 'Try again, or choose another provider or model.' };
  }
}
