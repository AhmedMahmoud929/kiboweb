import { z } from 'zod';
import type { AiCall, Provider } from '../core/deps';
import { AppError, type Reason } from '../core/errors';
import { isFreeRoute, type Model } from '../providers';

interface Transport {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

export interface ProviderOptions extends Transport {
  apiKey: string;
}

const reasonOf = (status: number | 'unknown'): Reason => (status === 401 || status === 403 ? 'bad_key' : status === 402 || status === 429 || status === 529 ? 'limit' : 'other');

const Refusal = z.object({ error: z.object({ message: z.string().default(''), details: z.array(z.object({ retryDelay: z.string().optional(), violations: z.array(z.object({ quotaId: z.string().optional() })).optional() })).optional() }) });

/** What a 429 is about: a free plan that is used up, or a pause of some seconds. Its text is only looked at here, because it can quote what was sent. */
function limitOf(text: string, headers: Headers): { reason: Reason; seconds: number | null } {
  const reply = parseJson(text);
  // Google wraps it in a list.
  const parsed = Refusal.safeParse(Array.isArray(reply) ? reply[0] : reply);
  const { message, details = [] } = parsed.success ? parsed.data.error : { message: '' };
  const quotas = details.flatMap((d) => d.violations ?? []).map((v) => v.quotaId ?? '');
  const reset = Number(headers.get('x-ratelimit-reset'));
  const seconds = Number.parseFloat(details.find((d) => d.retryDelay)?.retryDelay ?? headers.get('retry-after') ?? '') || (reset > Date.now() ? (reset - Date.now()) / 1000 : null);
  if (/limit: 0\b/.test(message) && quotas.some((q) => q.includes('FreeTier'))) return { reason: 'not_free', seconds };
  if (quotas.some((q) => /PerDay.*FreeTier/.test(q)) || message.includes('free-models-per-day')) return { reason: 'day', seconds };
  return { reason: 'limit', seconds };
}

/** A free plan allows a few requests a minute, so a card waits its turn; someone who looks at the page waits less. */
const PATIENCE = { seconds: 65, urgent: 15 };

/** POSTs and returns the JSON reply, retrying 429 and 5xx twice. `errorIn` finds failures reported inside a 200 reply. */
async function post(
  transport: Transport,
  url: string,
  headers: Record<string, string>,
  body: string,
  { signal, urgent }: Pick<AiCall, 'signal' | 'urgent'>,
  errorIn: (reply: unknown) => number | 'unknown' | undefined = () => undefined,
): Promise<unknown> {
  const send = transport.fetch ?? fetch;
  const sleep = transport.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await send(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body,
        signal: AbortSignal.any([AbortSignal.timeout(transport.timeoutMs ?? 90_000), ...(signal ? [signal] : [])]),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'unknown';
      throw new AppError('unavailable', `AI request failed: ${name}`, name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'offline');
    }
    let status: number | 'unknown';
    let limit: ReturnType<typeof limitOf> | null = null;
    if (response.ok) {
      const reply: unknown = await response.json().catch(() => null);
      const failed = errorIn(reply);
      if (failed === undefined) return reply;
      status = failed;
    } else {
      status = response.status;
      if (status === 429) limit = limitOf(await response.text().catch(() => ''), response.headers);
      else await response.body?.cancel();
    }
    const pause = Math.max(2 ** attempt, limit?.seconds ?? 0);
    const retryable = status !== 'unknown' && (status === 429 || status >= 500) && (!limit || limit.reason === 'limit') && pause <= (urgent ? PATIENCE.urgent : PATIENCE.seconds);
    if (!retryable || attempt >= 2) throw new AppError('unavailable', `the AI service returned ${status}`, limit?.reason ?? reasonOf(status));
    await sleep(1000 * pause);
  }
}

export function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete json.$schema;
  return json;
}

// These reject a forced tool_choice with a 400; with "auto" the prompt has to ask for the tool.
const NO_FORCED_TOOL = /(opus|sonnet)-5-[56]|fable|mythos/;

const Reply = z.object({
  content: z.array(z.object({ type: z.string(), name: z.string().optional(), input: z.unknown().optional() })),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
});

export function createAnthropic(options: ProviderOptions): Provider {
  return async (call, model) => {
    const forced = !NO_FORCED_TOOL.test(model);
    const body = JSON.stringify({
      model,
      max_tokens: call.maxTokens,
      system: forced ? call.system : `${call.system}\nReply only by calling the tool ${call.toolName}.`,
      messages: [{
        role: 'user',
        content: call.content.map((c) => (c.type === 'text' ? c : { type: 'image', source: { type: 'base64', media_type: c.mediaType, data: c.base64 } })),
      }],
      tools: [{ name: call.toolName, description: 'Return the result.', input_schema: jsonSchema(call.schema) }],
      tool_choice: forced ? { type: 'tool', name: call.toolName } : { type: 'auto' },
    });
    const reply = Reply.safeParse(await post(options, 'https://api.anthropic.com/v1/messages', { 'x-api-key': options.apiKey, 'anthropic-version': '2023-06-01' }, body, call));
    if (!reply.success) throw new AppError('unavailable', 'AI reply had an unknown shape', 'bad_reply');
    const { content, usage } = reply.data;
    return {
      data: content.find((b) => b.type === 'tool_use' && b.name === call.toolName)?.input ?? null,
      model, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
    };
  };
}

// Strict structured output rejects these.
const VALIDATION_ONLY = new Set(['minLength', 'maxLength', 'minItems', 'maxItems', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'pattern', 'format', 'default', '$schema']);

export function strictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (typeof node !== 'object' || node === null) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (VALIDATION_ONLY.has(key)) continue;
    if (key === 'enum' || key === 'const' || key === 'required') out[key] = value;
    // The keys in here are names, not keywords.
    else if (key === 'properties' || key === '$defs') out[key] = Object.fromEntries(Object.entries(value as object).map(([name, child]) => [name, strictSchema(child)]));
    else out[key] = strictSchema(value);
  }
  if (out.type === 'object') {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties ?? {});
  }
  return out;
}

const Completion = z.object({
  choices: z.array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number(), cost: z.number().nullish() }).nullish(),
});

// Only the code is kept: the message can quote what was sent.
function errorIn(reply: unknown): number | 'unknown' | undefined {
  const body = reply as { error?: { code?: unknown }; choices?: { error?: { code?: unknown } }[] } | null;
  const error = body?.error ?? body?.choices?.[0]?.error;
  return error ? Number(error.code) || 'unknown' : undefined;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.trim().replace(/^```(?:json)?|```$/g, ''));
  } catch {
    return null;
  }
}

// Many models think before they answer and that counts as output. It is only a ceiling, so unused room costs nothing.
const THINKING_ROOM = 4000;

interface Chat { url: string; /** Newer OpenAI models refuse `max_tokens`. */ limit: 'max_tokens' | 'max_completion_tokens'; thinks?: boolean; extra?: (model: string) => object }
export type ChatService = 'openai' | 'gemini' | 'xai' | 'openrouter';
const CHAT: Record<ChatService, Chat> = {
  openai: { url: 'https://api.openai.com/v1', limit: 'max_completion_tokens', thinks: true },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', limit: 'max_tokens', thinks: true },
  xai: { url: 'https://api.x.ai/v1', limit: 'max_tokens' },
  openrouter: { url: 'https://openrouter.ai/api/v1', limit: 'max_tokens', // Free models are run by services that may keep what they get. The page says so where one is chosen.
    extra: (model) => ({ provider: { require_parameters: true, data_collection: isFreeRoute(model) ? 'allow' : 'deny' } }) },
};

/** OpenAI, and the services that speak its language. */
export function createChat(service: ChatService, options: ProviderOptions): Provider {
  const { url, limit, thinks, extra } = CHAT[service];
  return async (call, model) => {
    const schema = jsonSchema(call.schema);
    const body = JSON.stringify({
      model,
      [limit]: call.maxTokens + THINKING_ROOM,
      ...(thinks ? { reasoning_effort: call.job === 'write' ? 'medium' : 'low' } : {}),
      messages: [
        { role: 'system', content: `${call.system}\nFollow every limit in this JSON schema: ${JSON.stringify(schema)}` },
        {
          role: 'user',
          content: call.content.map((c) => (c.type === 'text' ? c : { type: 'image_url', image_url: { url: `data:${c.mediaType};base64,${c.base64}` } })),
        },
      ],
      response_format: { type: 'json_schema', json_schema: { name: call.toolName, strict: true, schema: strictSchema(schema) } },
      ...extra?.(model),
    });
    const reply = Completion.safeParse(await post(options, `${url}/chat/completions`, { authorization: `Bearer ${options.apiKey}` }, body, call, errorIn));
    if (!reply.success) throw new AppError('unavailable', 'AI reply had an unknown shape', 'bad_reply');
    const { choices, usage } = reply.data;
    const [choice] = choices;
    return {
      data: choice?.finish_reason === 'length' ? null : parseJson(choice?.message.content ?? ''),
      model, inputTokens: usage?.prompt_tokens ?? null, outputTokens: usage?.completion_tokens ?? null,
      ...(usage?.cost == null ? {} : { costUsd: usage.cost }),
    };
  };
}

const get = (url: string, headers: Record<string, string>) => fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
const anthropicModels = (key: string) => get('https://api.anthropic.com/v1/models?limit=100', { 'x-api-key': key, 'anthropic-version': '2023-06-01' });

/** Where a service says whether a key is good and which models it opens. OpenRouter's list is open to everyone, so its key has an address of its own. */
const listOf = (service: 'anthropic' | ChatService, key: string) =>
  service === 'anthropic' ? anthropicModels(key) : get(`${CHAT[service].url}/models`, service === 'openrouter' ? {} : { authorization: `Bearer ${key}` });

/** False only when the service itself says no: a bad connection says nothing about the key. */
export async function isKeyAccepted(service: 'anthropic' | ChatService, key: string): Promise<boolean> {
  const response = await (service === 'openrouter' ? get(`${CHAT.openrouter.url}/key`, { authorization: `Bearer ${key}` }) : listOf(service, key)).catch(() => null);
  // Google and xAI answer a wrong key with 400.
  return !(response && (response.status === 401 || response.status === 403 || (response.status === 400 && (service === 'gemini' || service === 'xai'))));
}

const AnthropicList = z.object({ data: z.array(z.object({ id: z.string(), display_name: z.string() })) });
const PlainList = z.object({ data: z.array(z.object({ id: z.string() })) });
const OpenRouterList = z.object({ data: z.array(z.object({ id: z.string(), name: z.string(), supported_parameters: z.array(z.string()).nullish(), architecture: z.object({ input_modalities: z.array(z.string()).nullish() }).nullish() })) });

/** Their lists also hold models that draw, listen or speak. */
const WRITERS: Record<'openai' | 'gemini' | 'xai', RegExp> = { openai: /^(gpt-\d|o\d)/, gemini: /^gemini-\d/, xai: /^grok-\d/ };
const NOT_WRITERS = /image|audio|realtime|tts|transcribe|embedding|live|video|search|instruct|robotics|computer-use|imagine/;

/** The models an account can use, or null when the service cannot be asked. */
export async function listModels(service: 'anthropic' | ChatService, key: string): Promise<Model[] | null> {
  if (!key && service !== 'openrouter') return null;
  const reply: unknown = await listOf(service, key).then((r) => r.json()).catch(() => null);
  if (service === 'anthropic') {
    const list = AnthropicList.safeParse(reply);
    return list.success ? list.data.data.map((m) => ({ id: m.id, name: m.display_name })) : null;
  }
  if (service === 'openrouter') {
    const list = OpenRouterList.safeParse(reply);
    // Cards need answers in a fixed shape, and choosing a photo needs eyes.
    return list.success
      ? list.data.data.filter((m) => m.supported_parameters?.includes('structured_outputs') && m.architecture?.input_modalities?.includes('image')).map((m) => ({ id: m.id, name: m.name })).sort((a, b) => a.name.localeCompare(b.name))
      : null;
  }
  const list = PlainList.safeParse(reply);
  if (!list.success) return null;
  return list.data.data.map((m) => m.id.replace(/^models\//, '')).filter((id) => WRITERS[service].test(id) && !NOT_WRITERS.test(id))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((id) => ({ id, name: id }));
}
