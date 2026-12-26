import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { z } from 'zod';
import { createClaudeCode, findClaude } from '../lib/ai/claude-code';
import type { Lookup, ProgramOptions, Spawn } from '../lib/ai/program';
import type { AiCall } from '../lib/core/deps';

const call: AiCall = { job: 'write', system: 'be kind', content: [{ type: 'text', text: 't' }], toolName: 'write_card', schema: z.object({ a: z.string().max(5) }), maxTokens: 100 };
const ok = {
  type: 'result', is_error: false, result: '', structured_output: { a: 'b' }, total_cost_usd: 0.01,
  usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 30, cache_creation_input_tokens: 400 },
};

function fakeSpawn() {
  const runs: { args: string[]; env: Record<string, string | undefined>; cwd: string; input: string; killed: boolean; finish(reply?: object, code?: number, stderr?: string): void }[] = [];
  const spawn: Spawn = (_command, args, options) => {
    const events = new EventEmitter();
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const run = {
      args, env: options.env, cwd: options.cwd, input: '', killed: false,
      finish(reply?: object, code = 0, error = '') {
        stdout.end(reply ? `{"type":"system"}\nnot json\n${JSON.stringify(reply)}\n` : '');
        stderr.end(error);
        setImmediate(() => events.emit('close', code));
      },
    };
    stdin.on('data', (chunk) => (run.input += String(chunk)));
    runs.push(run);
    return Object.assign(events, { stdin, stdout, stderr, kill: () => (run.killed = true) });
  };
  return { spawn, runs };
}

const tick = () => new Promise((done) => setTimeout(done, 5));
function setup(env: Record<string, string> = {}, options: Partial<ProgramOptions> = {}) {
  const fake = fakeSpawn();
  const provider = createClaudeCode({ env: { CLAUDE_PATH: process.execPath, ...env }, spawn: fake.spawn, ...options });
  return { ...fake, ai: (c: AiCall, model = 'sonnet') => provider(c, model) };
}
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1];

test('passes the call as arguments and stdin, and reads the result line', async () => {
  const { ai, runs } = setup();
  const answer = ai({ ...call, content: [...call.content, { type: 'image', mediaType: 'image/png', base64: 'AA==' }] });
  await tick();
  const run = runs[0];
  assert.ok(run);
  assert.deepEqual(run.args.slice(0, -1), [
    '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', 'sonnet', '--effort', 'medium', '--system-prompt', 'be kind',
    '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--json-schema',
  ]);
  assert.match(run.args.at(-1) ?? '', /"maxLength":5/);
  assert.ok(run.input.endsWith('\n'));
  assert.deepEqual(JSON.parse(run.input), {
    type: 'user',
    message: { role: 'user', content: [{ type: 'text', text: 't' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AA==' } }] },
  });
  run.finish(ok);
  assert.deepEqual(await answer, { data: { a: 'b' }, model: 'sonnet', inputTokens: 431, outputTokens: 2, costUsd: 0.01 });
});

test('uses the model from Settings and thinks longer only for writing', async () => {
  for (const [job, effort] of [['write', 'medium'], ['check', 'low'], ['photo', 'low']] as const) {
    const { ai, runs } = setup();
    const answer = ai({ ...call, job }, 'haiku');
    await tick();
    assert.deepEqual([flag(runs[0]?.args ?? [], '--model'), flag(runs[0]?.args ?? [], '--effort')], ['haiku', effort]);
    runs[0]?.finish({ type: 'result', is_error: false });
    assert.equal((await answer).data, null);
  }
});

test('says so when Claude Code is not installed', async () => {
  const { ai } = setup({ CLAUDE_PATH: '/gone' });
  await assert.rejects(ai(call), { code: 'unavailable', message: /CLAUDE_PATH is \/gone/ });
});

test('every failure is unavailable, and says why', async () => {
  const cases: [object | undefined, number, string, RegExp, string][] = [
    [{ ...ok, is_error: true, result: 'x'.repeat(300) }, 1, '', /^Claude Code: x{200}$/, 'other'],
    [{ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }, 1, '', /Not logged in/, 'signed_out'],
    [undefined, 1, 'authentication_error', /authentication_error/, 'signed_out'],
    [undefined, 2, '', /^Claude Code: stopped with exit code 2$/, 'other'],
    [undefined, 0, '', /^Claude Code: no result$/, 'other'],
    [{ type: 'result', is_error: true, result: "You've hit your weekly limit" }, 1, '', /limit/, 'limit'],
  ];
  for (const [reply, code, stderr, message, reason] of cases) {
    const { ai, runs } = setup();
    const answer = assert.rejects(ai(call), { code: 'unavailable', message, reason });
    await tick();
    runs[0]?.finish(reply, code, stderr);
    await answer;
    assert.equal(runs.length, 1);
  }
});

test('kills after the timeout and frees the slot', async () => {
  const { ai, runs } = setup({}, { timeoutMs: 20 });
  const all = [ai(call), ai(call), ai(call)].map((p) => assert.rejects(p, { code: 'unavailable', message: /no answer after/ }));
  await Promise.all(all);
  assert.deepEqual(runs.map((r) => r.killed), [true, true, true]);
});

test('runs at most four at once', async () => {
  const { ai, runs } = setup();
  const answers = Array.from({ length: 6 }, () => ai(call));
  await tick();
  assert.equal(runs.length, 4);
  runs[0]?.finish(ok);
  await tick();
  assert.equal(runs.length, 5);
  runs[1]?.finish(ok);
  runs[2]?.finish(ok);
  await tick();
  assert.equal(runs.length, 6);
  runs.slice(3).forEach((r) => r.finish(ok));
  await Promise.all(answers);
});

test('someone who is waiting does not queue, and can stop waiting', async () => {
  const { ai, runs } = setup();
  const stop = new AbortController();
  const cards = Array.from({ length: 4 }, () => ai(call));
  const urgent = assert.rejects(ai({ ...call, urgent: true, signal: stop.signal }), { reason: 'timeout' });
  await tick();
  assert.equal(runs.length, 5);
  stop.abort();
  await urgent;
  const others = runs.filter((r) => !r.killed);
  assert.equal(others.length, 4);
  for (const r of others) r.finish(ok);
  await Promise.all(cards);
});

test('keys never reach the child, which runs in an empty folder', async () => {
  const secrets = { ANTHROPIC_API_KEY: 'a', ANTHROPIC_AUTH_TOKEN: 'b', OPENROUTER_API_KEY: 'c', PIXABAY_API_KEY: 'd' };
  const { ai, runs } = setup({ ...secrets, KEEP: 'yes' });
  const answer = ai(call);
  await tick();
  assert.deepEqual(Object.keys(runs[0]?.env ?? {}).sort(), ['CLAUDE_PATH', 'KEEP']);
  assert.match(runs[0]?.cwd ?? '', /kiboweb-claude-/);
  runs[0]?.finish(ok);
  await answer;
});

test('finds a program it can start without a shell', () => {
  const look = (platform: NodeJS.Platform, env: Record<string, string>, files: string[], bin = 'bin/claude.exe') =>
    findClaude({ env, platform, home: platform === 'win32' ? 'C:\\Users\\me' : '/home/me', exists: (p) => files.includes(p), read: () => JSON.stringify({ bin: { claude: bin } }) } satisfies Lookup);
  const run = (command: string) => ({ command, args: [] });
  assert.deepEqual(look('linux', { PATH: '/a:/b' }, ['/b/claude']), run('/b/claude'));
  assert.deepEqual(look('linux', { CLAUDE_PATH: '/x/claude', PATH: '/b' }, ['/x/claude', '/b/claude']), run('/x/claude'));
  assert.throws(() => look('linux', { CLAUDE_PATH: '/gone' }, []), /CLAUDE_PATH is \/gone/);
  assert.throws(() => look('linux', { PATH: '/a' }, []), /Install it .* CLAUDE_PATH/);

  const npm = 'C:\\npm';
  const pkg = `${npm}\\node_modules\\@anthropic-ai\\claude-code`;
  const cmd = [`${npm}\\claude.cmd`, `${pkg}\\package.json`];
  const env = { Path: `"C:\\other";${npm}` };
  assert.deepEqual(look('win32', env, [...cmd, 'C:\\other\\claude.exe']), run('C:\\other\\claude.exe'));
  assert.deepEqual(look('win32', env, [...cmd, 'C:\\Users\\me\\.local\\bin\\claude.exe']), run('C:\\Users\\me\\.local\\bin\\claude.exe'));
  assert.deepEqual(look('win32', env, [...cmd, `${pkg}\\bin\\claude.exe`]), run(`${pkg}\\bin\\claude.exe`));
  assert.deepEqual(look('win32', env, [...cmd, `${pkg}\\cli.js`], 'cli.js'), { command: process.execPath, args: [`${pkg}\\cli.js`] });
  assert.deepEqual(look('win32', { CLAUDE_PATH: `${npm}\\claude.cmd` }, [...cmd, `${pkg}\\cli.js`], 'cli.js'), { command: process.execPath, args: [`${pkg}\\cli.js`] });
  assert.throws(() => look('win32', env, cmd), /was not found/);
});
