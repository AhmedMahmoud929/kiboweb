import type { Reason } from '../core/errors';

export class ApiError extends Error {
  constructor(message: string, readonly reason?: Reason) {
    super(message);
  }
}

/** Calls a route of this site. A failure always has a message that can be shown. */
export async function api<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const raw = body instanceof Blob;
  const response = await fetch(`/api/${path}`, {
    method, signal: signal ?? null,
    ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' } }),
  }).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    throw new ApiError('KiboWeb isn’t running. Start it again in the terminal.', 'offline');
  });
  const reply = (await response.json().catch(() => null)) as (T & { message?: string; reason?: Reason }) | null;
  if (!response.ok) throw new ApiError(reply?.message ?? 'Something went wrong.', reply?.reason);
  return reply as T;
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');
