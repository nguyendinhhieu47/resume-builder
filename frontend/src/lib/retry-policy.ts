/**
 * @file retry-policy.ts
 * @description Pure retry policy for API calls that hit a cold serverless instance or a
 * briefly unavailable upstream. Free of Next/React imports so it can be unit-tested directly.
 */

/** Wait before retry attempt N (index = attempt number, starting at 0). */
export const RETRY_DELAYS_MS: readonly number[] = [500, 1500];

const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const SAFE_METHODS = new Set(['GET', 'HEAD']);

export interface RetryInput {
  method: string;
  status?: number;
  networkError: boolean;
  hasIdempotencyKey: boolean;
  /** Zero-based index of the attempt that just failed. */
  attempt: number;
}

/**
 * Retry only transient failures (502/503/504 or a network error), only while attempts remain,
 * and only when replaying the request is safe: GET/HEAD, or a mutation carrying an Idempotency-Key.
 * 4xx responses and aborted requests are never retried (callers must not report aborts as networkError).
 */
export function shouldRetry(input: RetryInput): boolean {
  if (input.attempt >= RETRY_DELAYS_MS.length) return false;
  const transient =
    input.networkError || (input.status !== undefined && RETRYABLE_STATUSES.has(input.status));
  if (!transient) return false;
  return SAFE_METHODS.has(input.method.toUpperCase()) || input.hasIdempotencyKey;
}

export function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
