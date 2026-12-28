// What every AI program on this computer needs: finding it, starting it in an empty folder without a shell, and reading why it failed.
// It answers on its owner's own plan. KiboWeb never handles a login or a token.
import { spawn as nodeSpawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, posix, win32 } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { AppError, type Reason } from '../core/errors';

export type Env = Record<string, string | undefined>;
export interface Program { command: string; args: string[] }

export interface Lookup {
  env: Env;
  platform: NodeJS.Platform;
  home: string;
  exists(path: string): boolean;
  read(path: string): string;
  /** Full paths of what is in a folder, newest first; empty when it is not there. */
  list?(dir: string): string[];
}

export interface ProgramSpec {
  name: string;
  /** What is typed in a terminal. */
  command: string;
  /** Names the program in .env when it is not found by itself. */
  pathVar: string;
  site: string;
  /** The npm package, for installs that only put a .cmd file on PATH. */
  npm?: string[];
  /** Where its own installer puts it on Windows. Folders ending in * stand for every folder inside. */
  windows: (home: string, env: Env) => string[];
}

export const thisMachine = (env: Env): Lookup => ({
  env, platform: process.platform, home: homedir(), exists: existsSync, read: (path) => readFileSync(path, 'utf8'),
  list(dir) {
    try {
      return readdirSync(dir).map((name) => join(dir, name)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    } catch {
      return [];
    }
  },
});

/** Finds something that can be started without a shell, which would mangle the JSON arguments. */
export function findProgram(spec: ProgramSpec, { env, platform, home, exists, read, list = () => [] }: Lookup): Program {
  const { command, npm, pathVar } = spec;
  const windows = platform === 'win32';
  const path = windows ? win32 : posix;
  const run = (file: string): Program => (/\.[cm]?js$/i.test(file) ? { command: process.execPath, args: [file] } : { command: file, args: [] });
  // npm on Windows only puts a .cmd on PATH; the real program is in the package beside it.
  const behindCmd = (cmd: string): Program | null => {
    if (!npm) return null;
    const root = path.join(path.dirname(cmd), 'node_modules', ...npm);
    const manifest = path.join(root, 'package.json');
    if (!exists(manifest)) return null;
    const { bin } = JSON.parse(read(manifest)) as { bin?: string | Record<string, string> };
    const target = typeof bin === 'string' ? bin : bin?.[command];
    return target && exists(path.join(root, target)) ? run(path.join(root, target)) : null;
  };

  const set = env[pathVar]?.trim();
  if (set) {
    const program = !exists(set) ? null : windows && /\.cmd$/i.test(set) ? behindCmd(set) : run(set);
    if (program) return program;
    throw new Error(`${pathVar} is ${set}, which cannot be started. Point it at the ${command} program.`);
  }

  const dirs = (env.PATH ?? env.Path ?? '').split(path.delimiter).map((d) => d.replaceAll('"', '')).filter(Boolean);
  const inPath = (name: string) => dirs.map((d) => path.join(d, name)).filter(exists);
  const direct = inPath(windows ? `${command}.exe` : command)[0];
  if (direct) return run(direct);
  if (windows) {
    const places = spec.windows(home, env).flatMap((dir) => (dir.endsWith('*') ? list(dir.slice(0, -2)) : [dir]));
    const own = places.map((dir) => path.join(dir, `${command}.exe`)).find(exists);
    if (own) return run(own);
    for (const cmd of inPath(`${command}.cmd`)) {
      const program = behindCmd(cmd);
      if (program) return program;
    }
  }
  throw new Error(`${spec.name} was not found. Install it (${spec.site}) or set ${pathVar} to the ${command} program.`);
}

export function hasProgram(spec: ProgramSpec, env: Env): boolean {
  try {
    findProgram(spec, thisMachine(env));
    return true;
  } catch {
    return false;
  }
}

// A key in the child would make it bill an account instead of the plan it is signed in with; the rest it has no use for.
const SECRET = /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|OPENROUTER_API_KEY|PIXABAY_API_KEY|PEXELS_API_KEY|OPENAI_API_KEY|CODEX_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|XAI_API_KEY|CURSOR_API_KEY)$/i;

export interface Child {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  kill(signal?: NodeJS.Signals): boolean;
  on(event: 'error', listener: (error: Error) => void): unknown;
  on(event: 'close', listener: (code: number | null) => void): unknown;
}
export type Spawn = (command: string, args: string[], options: { cwd: string; env: Env; windowsHide: boolean; shell: false }) => Child;

export interface ProgramOptions { env: Env; spawn?: Spawn; timeoutMs?: number }
export interface Output { code: number | null; stdout: string; stderr: string }
export interface Runner {
  /** Starts the program and waits for it to end. `onLine` gets each line it writes, at once. */
  run(args: string[], input: string, options?: { signal?: AbortSignal | undefined; urgent?: boolean | undefined; timeoutMs?: number; onLine?: ((line: string) => void) | undefined }): Promise<Output>;
  /** Starts the program and leaves it running. */
  open(args: string[]): Child;
  /** The empty folder it is started in. */
  folder(): string;
  failure(message: string, reason?: Reason): AppError;
}

const MAX_RUNNING = 4;

export function createRunner(spec: ProgramSpec, { env, spawn = nodeSpawn as unknown as Spawn, timeoutMs: usual = 240_000 }: ProgramOptions): Runner {
  const childEnv = Object.fromEntries(Object.entries(env).filter(([name]) => !SECRET.test(name)));
  // Empty, so that no project's instructions are read.
  let cwd = '';

  const failure = (message: string, reason?: Reason): AppError => {
    const guess: Reason = /not logged in|not signed in|sign in|log ?in|authenticat|invalid api key|unauthorized|oauth/i.test(message) ? 'signed_out'
      : /limit reached|usage limit|rate.?limit|hit your .*limit|quota|overloaded/i.test(message) ? 'limit'
      : /ENOTFOUND|ECONNREFUSED|ECONNRESET|connection error|network|error sending request/i.test(message) ? 'offline' : 'other';
    return new AppError('unavailable', `${spec.name}: ${message.slice(0, 200)}`, reason ?? guess);
  };

  let running = 0;
  const waiting: (() => void)[] = [];
  const takeSlot = async () => {
    if (running < MAX_RUNNING) running++;
    else await new Promise<void>((go) => waiting.push(go));
  };
  // A waiting call takes over the slot, so the count does not change.
  const freeSlot = () => {
    const next = waiting.shift();
    if (next) next();
    else running--;
  };

  const exec = (program: Program, args: string[], input: string, timeoutMs: number, signal?: AbortSignal, onLine?: (line: string) => void) =>
    new Promise<Output>((resolve, reject) => {
      const child = spawn(program.command, [...program.args, ...args], { cwd, env: childEnv, windowsHide: true, shell: false });
      let stdout = '';
      let stderr = '';
      let rest = '';
      const stop = (message: string) => {
        done();
        child.kill('SIGKILL');
        reject(failure(message, 'timeout'));
      };
      const timer = setTimeout(() => stop(`no answer after ${Math.round(timeoutMs / 1000)} s`), timeoutMs);
      const onAbort = () => stop('stopped waiting');
      signal?.addEventListener('abort', onAbort, { once: true });
      const done = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk;
        if (!onLine) return;
        const lines = (rest + chunk).split('\n');
        rest = lines.pop() ?? '';
        lines.forEach(onLine);
      });
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
      child.on('error', (error) => {
        done();
        reject(failure(error.message, 'not_installed'));
      });
      child.on('close', (code) => {
        done();
        resolve({ code, stdout, stderr });
      });
      // A child that dies early breaks the pipe; "close" reports why.
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    });

  const find = (): Program => {
    try {
      return findProgram(spec, thisMachine(env));
    } catch (error) {
      throw new AppError('unavailable', error instanceof Error ? error.message : `${spec.name} was not found.`, 'not_installed');
    }
  };
  const folder = () => (cwd ||= mkdtempSync(join(tmpdir(), `kiboweb-${spec.command}-`)));

  return {
    failure,
    folder,
    open(args) {
      const program = find();
      return spawn(program.command, [...program.args, ...args], { cwd: folder(), env: childEnv, windowsHide: true, shell: false });
    },
    async run(args, input, { signal, urgent, timeoutMs = usual, onLine } = {}) {
      const program = find();
      folder();
      // A learner who is waiting does not queue behind cards made in the background.
      if (urgent) return exec(program, args, input, timeoutMs, signal, onLine);
      await takeSlot();
      return exec(program, args, input, timeoutMs, signal, onLine).finally(freeSlot);
    },
  };
}

/** Text too long or too delicate for an argument goes through files that are gone afterwards. */
export async function withFiles<T>(files: Record<string, string | Buffer>, work: (path: (name: string) => string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'kiboweb-call-'));
  try {
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return await work((name) => join(dir, name));
  } finally {
    // Windows may still hold a file of a program that was just stopped.
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 2 }); } catch { /* left to the system's own cleaning */ }
  }
}

/** Every line that is a JSON object. */
export function jsonLines(stdout: string): Record<string, unknown>[] {
  return stdout.split('\n').flatMap((line) => {
    if (!line.trimStart().startsWith('{')) return [];
    try {
      return [JSON.parse(line) as Record<string, unknown>];
    } catch {
      return [];
    }
  });
}

/** The first JSON object in a text that may have other lines around it. */
export function jsonIn(text: string): unknown {
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  if (from < 0 || to < from) return null;
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}
