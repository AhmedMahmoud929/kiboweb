export type ErrorCode = 'bad_request' | 'forbidden' | 'not_found' | 'unavailable' | 'signed_out';

/**
 * Why an AI service gave no answer. All but `bad_reply` will hit the next request as well.
 * `day`: the free requests of today are used up. `not_free`: the free plan does not open this model.
 */
export const REASONS = ['not_installed', 'signed_out', 'no_key', 'bad_key', 'limit', 'day', 'not_free', 'timeout', 'offline', 'bad_reply', 'other'] as const;
export type Reason = (typeof REASONS)[number];

/** An error the page can show. Its message must never hold a key or what the learner wrote. */
export class AppError extends Error {
  override name = 'AppError';
  constructor(readonly code: ErrorCode, message: string = code, readonly reason?: Reason) {
    super(message);
  }
}

/**
 * Next.js bundles this file more than once while `app()` is shared between the bundles,
 * so an error can come from another copy of the class and `instanceof` would miss it.
 */
export const isAppError = (error: unknown): error is AppError => error instanceof Error && error.name === 'AppError';
