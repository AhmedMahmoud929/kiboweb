import type { Reason } from '../core/errors';

export class ApiError extends Error {
  constructor(message: string, readonly reason?: Reason) {
    super(message);
  }
}

const unreachable = () => new ApiError(['localhost', '127.0.0.1'].includes(location.hostname) ? 'KiboWeb isn’t running. Start it again in the terminal.' : 'KiboWeb can’t be reached. Check your internet connection.', 'offline');

/** Calls a route of this site. A failure always has a message that can be shown. */
export async function api<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const raw = body instanceof Blob;
  const response = await fetch(`/api/${path}`, {
    method, signal: signal ?? null,
    ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' } }),
  }).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    throw unreachable();
  });
  const reply = (await response.json().catch(() => null)) as (T & { message?: string; reason?: Reason }) | null;
  if (response.status === 401) location.assign('/login');
  if (!response.ok) throw new ApiError(reply?.message ?? 'Something went wrong.', reply?.reason);
  return reply as T;
}

/** Calls a route that answers in pieces (`inPieces`). `onPiece` gets each one as it comes; the last is the answer. */
export async function apiInPieces<T>(path: string, body: unknown, signal: AbortSignal, onPiece: (piece: T) => void = () => {}): Promise<T> {
  const response = await fetch(`/api/${path}`, { method: 'POST', signal, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }).catch((error: unknown) => {
    if (signal.aborted) throw error;
    throw unreachable();
  });
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  type Piece = T & { error?: string; message?: string; reason?: Reason };
  let rest = '';
  let last: Piece | null = null;
  for (let read = await reader?.read(); read && !read.done; read = await reader?.read()) {
    const lines = (rest + read.value).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      last = JSON.parse(line) as Piece;
      if (!last.error) onPiece(last);
    }
  }
  // What the server refuses before it starts has no line end.
  const reply = rest ? (JSON.parse(rest) as Piece) : last;
  if (response.status === 401) location.assign('/login');
  if (!response.ok || !reply || reply.error) throw new ApiError(reply?.message ?? 'Something went wrong.', reply?.reason);
  return reply;
}

let readyAt = 0;
/** Words that can be tapped are on the screen: the AI gets ready, so that the first meaning is fast too. */
export function readyForWords() {
  if (Date.now() - readyAt < 3 * 60_000) return;
  readyAt = Date.now();
  void fetch('/api/lookup/ready', { method: 'POST' }).catch(() => {});
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');
