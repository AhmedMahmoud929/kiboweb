import type { z } from 'zod';
import type { Ai, AiCall } from './deps';

export type Parsed<T> = { ok: true; value: T } | { ok: false; problems: string[] };

export function parseWith<T>(schema: z.ZodType<T>, data: unknown): Parsed<T> {
  const result = schema.safeParse(data);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, problems: result.error.issues.slice(0, 12).map((i) => `${i.path.join('.') || 'answer'}: ${i.message}`) };
}

/** Calls the model and, when the answer fails `parse`, calls once more with the problems listed. */
export async function ask<T>(ai: Ai, call: AiCall, parse: (data: unknown) => Parsed<T>): Promise<{ result: Parsed<T>; data: unknown }> {
  const first = await ai(call);
  const firstResult = parse(first.data);
  if (firstResult.ok) return { result: firstResult, data: first.data };
  const second = await ai({
    ...call,
    content: [...call.content, { type: 'text', text: `Your previous answer was rejected. Answer again in the same format and fix exactly these problems:\n- ${firstResult.problems.join('\n- ')}` }],
  });
  return { result: parse(second.data), data: second.data };
}
