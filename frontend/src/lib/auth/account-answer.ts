/**
 * @file account-answer.ts
 * @description Reads what the Go API's account endpoints answer. Pure; `account-api.ts` makes the
 * request.
 */

import { ZodError, type z } from 'zod';

import type { AccountResult } from './account-result.ts';

const number = (value: unknown) => (typeof value === 'number' ? value : undefined);

/**
 * `path` is only for the log. Throws when the connection breaks off, which the caller reports as an
 * outage; an answer that is not what we expect is our fault and gets the general error instead.
 */
export async function readAccountAnswer<T = null>(
  res: Response,
  path: string,
  schema?: z.ZodType<T>
): Promise<AccountResult<T>> {
  if (!res.ok) {
    const error = (await res.json().catch(() => ({}))) as Record<string, unknown> | null;
    return {
      ok: false,
      code: typeof error?.code === 'string' ? error.code : 'UNKNOWN_ERROR',
      meta: {
        attemptsLeft: number(error?.attemptsLeft),
        retryAfterSeconds: number(error?.retryAfterSeconds),
      },
    };
  }
  if (!schema) return { ok: true, data: null as T };
  try {
    return { ok: true, data: schema.parse(await res.json()) };
  } catch (error) {
    let problem: string;
    if (error instanceof ZodError) {
      problem = error.issues.map((issue) => `${issue.path.join('.')} ${issue.code}`).join(', ');
    } else if (error instanceof SyntaxError) {
      problem = 'not JSON';
    } else {
      throw error;
    }
    // Never the message or the body: they can repeat an address.
    console.error(`[Account API] ${path} answered ${res.status} with something unexpected: ${problem}`);
    return { ok: false, code: 'UNEXPECTED_ANSWER', meta: {} };
  }
}
