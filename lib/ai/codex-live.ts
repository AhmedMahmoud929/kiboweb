// Codex kept running, for answers that someone is waiting for. Started anew for each word it takes 7 to 10 seconds, most of it
// before the question is even sent; kept running, with a conversation opened ahead, the first words are there in under 2.
import { z } from 'zod';
import { AppError } from '../core/errors';
import type { Child, Runner } from './program';

const IDLE = 10 * 60_000;
/** An opened conversation has a connection of its own, which does not stay open for ever. */
const FRESH = 4 * 60_000;
const START = 15_000;
/** How many kinds of question have a conversation waiting: words, sentences, answers in Review. */
const KINDS = 3;

const Reply = z.object({ id: z.number(), result: z.unknown().optional(), error: z.object({ message: z.string() }).optional() });
const Thread = z.object({ thread: z.object({ id: z.string() }) });
const Config = z.object({ config: z.object({ mcp_servers: z.record(z.string(), z.unknown()).nullish() }) });
const Event = z.object({
  method: z.string(),
  params: z.object({
    threadId: z.string(),
    delta: z.string().optional(),
    item: z.object({ type: z.string(), text: z.string().optional() }).optional(),
    tokenUsage: z.object({ last: z.object({ inputTokens: z.number(), outputTokens: z.number() }) }).optional(),
    turn: z.object({ id: z.string(), error: z.object({ message: z.string() }).nullish() }).optional(),
  }),
});
type Event = z.infer<typeof Event>;

export interface Question {
  model: string;
  system: string;
  text: string;
  schema: unknown;
  effort: string;
  signal?: AbortSignal | undefined;
  /** Called with all of the answer so far. */
  onText?: ((text: string) => void) | undefined;
}
export interface Answered { text: string; inputTokens: number | null; outputTokens: number | null }

interface Waiting { resolve: (result: unknown) => void; reject: (error: unknown) => void }

/** One running program. `closed` is called once, when it is gone for any reason. */
async function connect(runner: Runner, off: string[], closed: () => void) {
  const child: Child = runner.open(['app-server', ...off.flatMap((name) => ['--disable', name])]);
  const waiting = new Map<number, Waiting>();
  const listeners = new Map<string, (event: Event) => void>();
  const lost = new Set<(error: unknown) => void>();
  let id = 0;
  let rest = '';
  let stderr = '';

  const gone = (error: unknown) => {
    for (const { reject } of waiting.values()) reject(error);
    for (const tell of lost) tell(error);
    waiting.clear();
    lost.clear();
    closed();
  };
  child.on('error', (error) => gone(runner.failure(error.message, 'not_installed')));
  child.on('close', () => gone(runner.failure(stderr.trim().split('\n').at(-1) || 'stopped')));
  child.stdin.on('error', () => {});
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr = (stderr + chunk).slice(-2000)));
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) read(line);
  });
  const read = (line: string) => {
    let message: unknown;
    try { message = JSON.parse(line); } catch { return; }
    const event = Event.safeParse(message);
    if (event.success) return listeners.get(event.data.params.threadId)?.(event.data);
    const reply = Reply.safeParse(message);
    const request = reply.success && waiting.get(reply.data.id);
    if (!request) return;
    waiting.delete(reply.data.id);
    if (reply.data.error) request.reject(runner.failure(reply.data.error.message));
    else request.resolve(reply.data.result);
  };
  const send = (message: object) => void child.stdin.write(`${JSON.stringify(message)}\n`);
  const request = (method: string, params: object) => new Promise<unknown>((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    send({ id, method, params });
  });
  const stop = () => void child.kill();

  const timer = setTimeout(() => { gone(runner.failure('did not start', 'timeout')); stop(); }, START);
  try {
    await request('initialize', { clientInfo: { name: 'kiboweb', title: 'KiboWeb', version: '0.1.0' }, capabilities: null });
    send({ method: 'initialized' });
    // Everything the learner added to Codex for other work stays out: it only costs time here.
    const read = Config.safeParse(await request('config/read', { includeLayers: false }).catch(() => null));
    const servers = Object.keys((read.success && read.data.config.mcp_servers) || {});
    const config = { 'skills.include_instructions': false, project_doc_max_bytes: 0, web_search: 'disabled', ...Object.fromEntries(servers.map((name) => [`mcp_servers.${name}.enabled`, false])) };
    return { request, listeners, lost, stop, config };
  } catch (error) {
    stop();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
type Connection = Awaited<ReturnType<typeof connect>>;

export function createCodexLive(runner: Runner, switches: () => Promise<string[]>, now: () => number = Date.now) {
  let connection: Promise<Connection> | undefined;
  /** Conversations nobody has used yet, by model and rules; the one used last is at the end. */
  const spare = new Map<string, { thread: Promise<string>; at: number }>();
  let busy = 0;
  let idle: NodeJS.Timeout | undefined;

  const forget = () => {
    connection = undefined;
    spare.clear();
  };
  const connected = () => {
    if (!connection) {
      const mine = switches().then((off) => connect(runner, off, () => { if (connection === mine) forget(); }));
      connection = mine;
      mine.catch(() => { if (connection === mine) forget(); });
    }
    return connection;
  };
  /** Not used for a while: it does not have to keep its memory. */
  const rest = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { if (!busy) void connection?.then((c) => c.stop(), () => {}); }, IDLE);
    idle.unref();
  };

  const open = async (model: string, system: string): Promise<string> => {
    const { request, config } = await connected();
    const reply = Thread.safeParse(await request('thread/start', { model, cwd: runner.folder(), sandbox: 'read-only', approvalPolicy: 'never', ephemeral: true, baseInstructions: system, config }));
    if (!reply.success) throw runner.failure('opened no conversation');
    return reply.data.thread.id;
  };
  const keyOf = (model: string, system: string) => `${model}\n${system}`;
  const isFresh = (key: string) => now() - (spare.get(key)?.at ?? -FRESH) < FRESH;

  /** Lets the program forget a conversation. */
  const drop = (thread: Promise<string>) => void Promise.all([thread, connection]).then(([threadId, c]) => c?.request('thread/unsubscribe', { threadId })).catch(() => {});

  /** Opens a conversation ahead. It asks nothing yet. */
  const prepare = (model: string, system: string) => {
    const key = keyOf(model, system);
    rest();
    if (isFresh(key)) return;
    const old = spare.get(key);
    if (old) drop(old.thread);
    const thread = open(model, system);
    const mine = { thread, at: now() };
    spare.delete(key);
    spare.set(key, mine);
    thread.catch(() => { if (spare.get(key) === mine) spare.delete(key); });
    const [oldest] = spare;
    if (spare.size > KINDS && oldest) {
      spare.delete(oldest[0]);
      drop(oldest[1].thread);
    }
  };

  const take = (model: string, system: string): Promise<string> => {
    const key = keyOf(model, system);
    const ready = spare.get(key)?.thread;
    const fresh = isFresh(key);
    spare.delete(key);
    if (ready && fresh) return ready;
    if (ready) drop(ready);
    return open(model, system);
  };

  const ask = async ({ model, system, text, schema, effort, signal, onText }: Question): Promise<Answered> => {
    busy++;
    try {
      const thread = await take(model, system);
      const { request, listeners, lost } = await connected();
      signal?.throwIfAborted();
      let stop = () => {};
      const answer = await new Promise<Answered>((resolve, reject) => {
        let said = '';
        let whole: string | undefined;
        let turn: string | undefined;
        let usage: { inputTokens: number; outputTokens: number } | undefined;
        const onAbort = () => {
          if (turn) request('turn/interrupt', { threadId: thread, turnId: turn }).catch(() => {});
          reject(runner.failure('stopped waiting', 'timeout'));
        };
        stop = () => {
          signal?.removeEventListener('abort', onAbort);
          listeners.delete(thread);
          lost.delete(reject);
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        lost.add(reject);
        listeners.set(thread, ({ method, params }) => {
          if (method === 'turn/started') turn = params.turn?.id;
          else if (method === 'item/agentMessage/delta') {
            said += params.delta ?? '';
            onText?.(said);
          }
          else if (method === 'item/completed' && params.item?.type === 'agentMessage') whole = params.item.text;
          else if (method === 'thread/tokenUsage/updated') usage = params.tokenUsage?.last;
          else if (method === 'turn/completed') {
            const error = params.turn?.error?.message;
            const text = whole ?? said;
            if (error || !text) reject(runner.failure(error || 'no result'));
            else resolve({ text, inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null });
          }
        });
        request('turn/start', { threadId: thread, effort, input: [{ type: 'text', text, text_elements: [] }], outputSchema: schema }).catch(reject);
      }).finally(() => stop());
      drop(Promise.resolve(thread));
      // The next word usually comes soon.
      prepare(model, system);
      return answer;
    } catch (error) {
      if (signal?.aborted && !(error instanceof AppError)) throw runner.failure('stopped waiting', 'timeout');
      throw error;
    } finally {
      busy--;
      rest();
    }
  };

  return { ask, prepare };
}
