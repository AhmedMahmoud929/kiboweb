import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { z } from 'zod';
import { createAntigravity } from '../lib/ai/antigravity';
import { createChat, listModels } from '../lib/ai/api';
import { createClaudeCode } from '../lib/ai/claude-code';
import { CODEX, createCodex } from '../lib/ai/codex';
import { createGrok } from '../lib/ai/grok';
import { findProgram, type Env, type Spawn } from '../lib/ai/program';
import type { AiCall } from '../lib/core/deps';
import { defaultsFor } from '../lib/providers';

const call: AiCall = { job: 'photo', system: 'be kind', content: [{ type: 'text', text: 'hello' }, { type: 'image', mediaType: 'image/png', base64: 'AA==' }], toolName: 't', schema: z.object({ a: z.string().max(5) }), maxTokens: 100 };
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1] ?? '';

/** Answers each start at once; `seen` also keeps what was in the files, which are gone afterwards. */
function world(answer: (args: string[]) => { out?: string; err?: string; code?: number }) {
  const seen: { args: string[]; env: Env; input: string; files: Record<string, string> }[] = [];
  const spawn: Spawn = (_command, args, { env }) => {
    const events = new EventEmitter();
    const [stdin, stdout, stderr] = [new PassThrough(), new PassThrough(), new PassThrough()];
    const files = Object.fromEntries(args.flatMap((a) => { const path = a.startsWith('model_instructions_file=') ? JSON.parse(a.slice(24)) as string : a; return existsSync(path) && path.includes('kiboweb-call') ? [[path.split(/[\\/]/).at(-1) ?? '', readFileSync(path, 'utf8')]] : []; }));
    const run = { args, env, input: '', files };
    seen.push(run);
    stdin.on('data', (chunk) => (run.input += String(chunk)));
    const { out = '', err = '', code = 0 } = answer(args);
    stdout.end(out);
    stderr.end(err);
    setTimeout(() => events.emit('close', code), 5);
    return Object.assign(events, { stdin, stdout, stderr, kill: () => true });
  };
  const me = process.execPath;
  return { seen, options: { spawn, env: { CODEX_PATH: me, GROK_PATH: me, ANTIGRAVITY_PATH: me, CLAUDE_PATH: me, OPENAI_API_KEY: 'x', XAI_API_KEY: 'x', GEMINI_API_KEY: 'x', KEEP: 'yes' } } };
}

test('Codex gets the rules, the schema and the photos as files, and only knows switches of its version', async () => {
  const w = world((args) => (args[0] === 'features' ? { out: 'shell_tool  stable  true\nother  stable true\n' }
    : { out: '{"type":"thread.started"}\n{"type":"item.completed","item":{"type":"agent_message","text":"{\\"a\\":\\"b\\"}"}}\n{"type":"turn.completed","usage":{"input_tokens":5,"cached_input_tokens":0,"output_tokens":3}}\n' }));
  const { ask } = createCodex(w.options);
  assert.deepEqual(await ask(call, 'gpt-6-luna'), { data: { a: 'b' }, model: 'gpt-6-luna', inputTokens: 5, outputTokens: 3 });
  await ask(call, 'gpt-6-luna');
  assert.equal(w.seen.filter((r) => r.args[0] === 'features').length, 1);
  const run = w.seen[1];
  assert.ok(run);
  assert.deepEqual(run.args.filter((_, i) => run.args[i - 1] === '--disable'), ['shell_tool']);
  assert.deepEqual([flag(run.args, '-s'), flag(run.args, '-m'), run.args.at(-1)], ['read-only', 'gpt-6-luna', '-']);
  assert.match(run.input, /^hello\n\(attached image 1\)$/);
  assert.deepEqual(Object.keys(run.files).sort(), ['image-1.png', 'schema.json', 'system.md']);
  assert.match(run.files['system.md'] ?? '', /^be kind\n.*"maxLength":5/s);
  assert.doesNotMatch(run.files['schema.json'] ?? '', /maxLength/);
  assert.deepEqual([run.env.OPENAI_API_KEY, run.env.KEEP], [undefined, 'yes']);
  assert.equal(existsSync(flag(run.args, '--output-schema')), false, 'files are removed');
});

test('each program says why it failed', async () => {
  const cases: [Parameters<typeof world>[0], string][] = [
    [() => ({ err: 'Not logged in. Run `codex login` or set CODEX_API_KEY.', code: 1 }), 'signed_out'],
    [() => ({ out: '{"type":"turn.failed","error":{"message":"You\'ve hit your usage limit."}}', code: 1 }), 'limit'],
  ];
  for (const [answer, reason] of cases) await assert.rejects(createCodex(world(answer).options).ask(call, 'm'), { code: 'unavailable', reason });
  await assert.rejects(createGrok(world(() => ({ out: '{"type":"error","message":"Not signed in. Run grok login"}', code: 1 })).options).ask(call, 'm'), { reason: 'signed_out' });
  await assert.rejects(createAntigravity(world(() => ({ out: '{"status":"ERROR","error":{"message":"quota exceeded"}}', code: 1 })).options).ask(call, 'm'), { reason: 'limit' });
  await assert.rejects(createAntigravity(world(() => ({ err: 'authentication required', code: 1 })).options).ask(call, 'm'), { reason: 'signed_out' });
});

test('Claude Code hands over its answer while it writes, when someone waits for it', async () => {
  const lines = [
    { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Let me see' } } },
    { type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'tool_use' } } },
    ...['{"a":', '"b"}'].map((partial_json) => ({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json } } })),
    { type: 'result', is_error: false, structured_output: { a: 'b' } },
  ];
  const w = world(() => ({ out: lines.map((l) => `${JSON.stringify(l)}\n`).join('') }));
  const ask = createClaudeCode(w.options);
  const said: string[] = [];
  assert.deepEqual((await ask({ ...call, onText: (text) => said.push(text) }, 'sonnet')).data, { a: 'b' });
  assert.deepEqual(said, ['{"a":', '{"a":"b"}']);
  await ask(call, 'sonnet');
  assert.deepEqual(w.seen.map((r) => r.args.includes('--include-partial-messages')), [true, false]);
});

test('Grok Build and Antigravity answer in their own envelopes', async () => {
  const grok = world(() => ({ out: '{\n "text": "{\\"a\\":\\"x\\"}",\n "usage": {"input_tokens": 5, "output_tokens": 3},\n "structuredOutput": {"a": "b"}\n}' }));
  assert.deepEqual(await createGrok(grok.options).ask(call, 'grok-4.6'), { data: { a: 'b' }, model: 'grok-4.6', inputTokens: 5, outputTokens: 3 });
  assert.equal(grok.seen[0]?.files['prompt.txt'], 'hello');
  assert.match(flag(grok.seen[0]?.args ?? [], '--disallowed-tools'), /run_terminal_command/);
  assert.equal(grok.seen[0]?.env.XAI_API_KEY, undefined);
  const agy = world(() => ({ out: '{"status":"SUCCESS","response":"```json\\n{\\"a\\":\\"b\\"}\\n```"}' }));
  assert.deepEqual((await createAntigravity(agy.options).ask(call, 'gemini-3.8-flash')).data, { a: 'b' });
  assert.match(flag(agy.seen[0]?.args ?? [], '-p'), /^be kind\n\n.*hello$/s);
});

test('models are read from what the programs print', async () => {
  const codex = createCodex(world(() => ({ out: 'warning\n{"models":[{"slug":"gpt-6.2-sol","display_name":"GPT-6.2-Sol","visibility":"list"},{"slug":"hid","display_name":"H","visibility":"hide"}]}' })).options);
  assert.deepEqual(await codex.models(), [{ id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' }]);
  assert.deepEqual(await createGrok(world(() => ({ out: 'Default model: grok-4.6\n  * grok-4.6 (default)\n  - grok-4.5\n' })).options).models(), [{ id: 'grok-4.6', name: 'Grok 4.6' }, { id: 'grok-4.5', name: 'Grok 4.5' }]);
  assert.deepEqual(await createAntigravity(world(() => ({ out: 'gemini-3.8-flash  Gemini 3.8 Flash\nclaude-sonnet-5-6\n' })).options).models(), [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }, { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5 6' }]);
});

test('starts with the newest model of a family when the usual one is gone', () => {
  const list = (...ids: string[]) => ids.map((id) => ({ id, name: id }));
  assert.deepEqual(defaultsFor('openai', list('gpt-7-sol', 'gpt-6.9-sol', 'gpt-7-luna')), { write: 'gpt-7-sol', check: 'gpt-7-sol', photo: 'gpt-7-luna' });
  assert.equal(defaultsFor('openai', list('gpt-6.2-sol', 'gpt-7-sol')).write, 'gpt-6.2-sol');
  assert.equal(defaultsFor('xai', list('other')).write, 'other');
  assert.equal(defaultsFor('openrouter', list('openrouter/auto', 'anthropic/claude-sonnet-5.6')).write, 'anthropic/claude-sonnet-5.6');
  // Flash is free only a few times a day.
  assert.deepEqual(defaultsFor('gemini', list('gemini-3.8-flash', 'gemini-4.1-flash-lite')), { write: 'gemini-4.1-flash-lite', check: 'gemini-4.1-flash-lite', photo: 'gemini-4.1-flash-lite' });
});

test('finds the Codex of the desktop app, newest version first', () => {
  const bin = 'C:\\Users\\me\\AppData\\Local\\OpenAI\\Codex\\bin';
  const files = [`${bin}\\old\\codex.exe`, `${bin}\\new\\codex.exe`];
  const found = findProgram(CODEX, { env: {}, platform: 'win32', home: 'C:\\Users\\me', exists: (p) => files.includes(p), read: () => '', list: (dir) => (dir === bin ? [`${bin}\\new`, `${bin}\\old`] : []) });
  assert.equal(found.command, `${bin}\\new\\codex.exe`);
});

test('services with a key are asked in their own way', async () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const reply = { choices: [{ finish_reason: 'stop', message: { content: '{"a":"b"}' } }], usage: { prompt_tokens: 1, completion_tokens: 2 } };
  const fetch = (async (url: string, init: RequestInit) => (sent.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> }), Response.json(reply))) as unknown as typeof globalThis.fetch;
  for (const service of ['openai', 'gemini', 'xai', 'openrouter'] as const) assert.deepEqual((await createChat(service, { apiKey: 'k', fetch })(call, 'm')).data, { a: 'b' });
  assert.deepEqual(sent.map((s) => new URL(s.url).host), ['api.openai.com', 'generativelanguage.googleapis.com', 'api.x.ai', 'openrouter.ai']);
  assert.deepEqual(sent.map((s) => ['max_tokens', 'max_completion_tokens', 'reasoning_effort', 'provider'].filter((k) => k in s.body)), [['max_completion_tokens', 'reasoning_effort'], ['max_tokens', 'reasoning_effort'], ['max_tokens'], ['max_tokens', 'provider']]);
  assert.equal(await listModels('openai', ''), null, 'not asked without a key');
});

test('a free plan says when it is used up, and a full minute is waited out', async () => {
  const refuse = (quota: string, message: string, retryDelay = '34s') => Response.json([{ error: { code: 429, message, details: [{ violations: [{ quotaId: quota }] }, { retryDelay }] } }], { status: 429 });
  const minute = () => refuse('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', 'limit: 15');
  const good = () => Response.json({ choices: [{ message: { content: '{"a":"b"}' } }] });
  const run = async (answers: (() => Response)[], more: Partial<AiCall> = {}, service: 'gemini' | 'openrouter' = 'gemini') => {
    const waits: number[] = [];
    const fetch = (async () => answers.shift()?.()) as unknown as typeof globalThis.fetch;
    const reason = await createChat(service, { apiKey: 'k', fetch, sleep: async (ms) => void waits.push(ms) })({ ...call, ...more }, 'm').then(() => 'ok', (e: { reason: string }) => e.reason);
    return [reason, waits];
  };
  assert.deepEqual(await run([minute, minute, good]), ['ok', [34_000, 34_000]]);
  assert.deepEqual(await run([minute], { urgent: true }), ['limit', []], 'nobody looks at a page for so long');
  assert.deepEqual(await run([() => refuse('GenerateRequestsPerDayPerProjectPerModel-FreeTier', 'limit: 20')]), ['day', []]);
  assert.deepEqual(await run([() => refuse('GenerateRequestsPerDayPerProjectPerModel-FreeTier', 'limit: 0, model: x')]), ['not_free', []]);
  assert.deepEqual(await run([() => Response.json({ error: { message: 'Rate limit exceeded: free-models-per-day' } }, { status: 429 })], {}, 'openrouter'), ['day', []]);
  assert.deepEqual(await run([() => new Response('busy', { status: 429 }), good]), ['ok', [1000]]);
});

/** A Codex that keeps running. `answer` says what comes back for a question; undefined breaks the program off. */
function running(answer: (text: string) => string[] | undefined) {
  const starts: string[][] = [];
  const asked: { method: string; params: Record<string, unknown> }[] = [];
  const spawn: Spawn = (_command, args) => {
    starts.push(args);
    const events = new EventEmitter();
    const [stdin, stdout, stderr] = [new PassThrough(), new PassThrough(), new PassThrough()];
    const end = (code: number) => { stdout.end(); stderr.end(); setTimeout(() => events.emit('close', code), 2); };
    if (args[0] === 'features') { stdout.write('shell_tool  stable  true\n'); end(0); }
    if (args[0] === 'exec') { stdout.write('{"type":"item.completed","item":{"type":"agent_message","text":"{\\"a\\":\\"once\\"}"}}\n'); end(0); }
    const send = (message: object) => stdout.write(`${JSON.stringify(message)}\n`);
    let threads = 0;
    if (args[0] === 'app-server') stdin.on('data', (chunk) => String(chunk).trim().split('\n').forEach((line) => {
      const { id, method, params } = JSON.parse(line) as { id?: number; method: string; params: Record<string, unknown> };
      asked.push({ method, params });
      const threadId = params?.threadId;
      if (id !== undefined) send({ id, result: method === 'thread/start' ? { thread: { id: `t${++threads}` } } : method === 'config/read' ? { config: { mcp_servers: { mine: {} } } } : {} });
      if (method !== 'turn/start') return;
      const parts = answer((params.input as { text: string }[])[0]?.text ?? '');
      if (!parts) return end(1);
      send({ method: 'turn/started', params: { threadId, turn: { id: 'x' } } });
      for (const delta of parts) send({ method: 'item/agentMessage/delta', params: { threadId, delta } });
      send({ method: 'thread/tokenUsage/updated', params: { threadId, tokenUsage: { last: { inputTokens: 7, outputTokens: 2 } } } });
      send({ method: 'turn/completed', params: { threadId, turn: { id: 'x', error: null } } });
    }));
    return Object.assign(events, { stdin, stdout, stderr, kill: () => { end(0); return true; } });
  };
  return { starts, asked, options: { spawn, env: { CODEX_PATH: process.execPath } } };
}
const urgent: AiCall = { ...call, content: [{ type: 'text', text: 'hello' }], urgent: true };

test('Codex keeps running for someone who waits, tells the answer while it comes, and has the next conversation open', async () => {
  const w = running(() => ['{"a":', '"b"}']);
  const { ask, prepare } = createCodex(w.options);
  prepare(urgent, 'm');
  const seen: string[] = [];
  assert.deepEqual(await ask({ ...urgent, onText: (t) => seen.push(t) }, 'm'), { data: { a: 'b' }, model: 'm', inputTokens: 7, outputTokens: 2 });
  await ask(urgent, 'm');
  assert.deepEqual(seen, ['{"a":', '{"a":"b"}']);
  assert.deepEqual(w.starts.map((s) => s[0]), ['features', 'app-server']);
  const threads = w.asked.filter((a) => a.method === 'thread/start').map((a) => a.params);
  assert.equal(threads.length, 3, 'one for each question and one ahead');
  assert.deepEqual([threads[0]?.ephemeral, threads[0]?.sandbox, (threads[0]?.config as Record<string, unknown>)['mcp_servers.mine.enabled']], [true, 'read-only', false]);
  assert.deepEqual(w.asked.filter((a) => a.method === 'turn/start').map((a) => a.params.threadId), ['t1', 't2'], 'a word does not see the one before');
});

test('Codex is started for the one question when the running one breaks off, and a stopped question ends at once', async () => {
  const w = running(() => undefined);
  assert.deepEqual((await createCodex(w.options).ask(urgent, 'm')).data, { a: 'once' });
  const silent = running(() => []);
  const stop = new AbortController();
  const waiting = createCodex(silent.options).ask({ ...urgent, signal: stop.signal, onText: () => {} }, 'm');
  stop.abort();
  await assert.rejects(waiting, { reason: 'timeout' });
  assert.equal(silent.starts.some((s) => s[0] === 'exec'), false);
});
