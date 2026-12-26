import type { z } from 'zod';
import { AppError, isAppError, type ErrorCode } from './core/errors';

const STATUS: Record<ErrorCode, number> = { bad_request: 400, forbidden: 403, not_found: 404, unavailable: 503 };

/** Turns the errors of a route into `{ error, message }`. */
export function route<A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<unknown>) {
  return async (request: Request, ...args: A): Promise<Response> => {
    try {
      const result = await handler(request, ...args);
      return result instanceof Response ? result : Response.json(result ?? { ok: true });
    } catch (error) {
      if (isAppError(error)) return Response.json({ error: error.code, message: error.message, reason: error.reason }, { status: STATUS[error.code] });
      console.error(error);
      return Response.json({ error: 'unavailable', message: 'Something went wrong on the server.' }, { status: 500 });
    }
  };
}

export async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) throw new AppError('bad_request', parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  return parsed.data;
}

export type Params<K extends string> = { params: Promise<Record<K, string>> };
