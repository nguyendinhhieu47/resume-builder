/**
 * @file ai-errors.ts
 * @description Why the AI did not answer and what became of the credit, from what the server said.
 * The words are in `credits.errors`; the server's own are English and may quote the request.
 */

import type { AiProvider } from '../../../contracts/ai.contract.ts';
import type { CreditsOverview } from '../../../contracts/billing.contract.ts';

/**
 * - `none`: refused before a credit was taken.
 * - `checking`: the answer never came, so only the history can tell.
 * - `unknown`: it could not be found out.
 */
export type CreditOutcome = 'spent' | 'returned' | 'none' | 'checking' | 'unknown';

export interface AiFailure {
  /** The server's code, or `OFFLINE` or `TIMEOUT` when it did not answer. */
  code: string;
  /** The AI that was asked; another one may be chosen by now. */
  provider: AiProvider;
  resumesAt: string | null;
  /** Undefined for every AI but EzCV's, which take no credit. */
  credit: CreditOutcome | undefined;
  /** The balance known when it happened: a different one was read later. */
  seen: CreditsOverview | null;
}

const KEYS: Record<string, string> = {
  REGISTRATION_REQUIRED: 'registrationRequired',
  EMAIL_NOT_VERIFIED: 'emailNotVerified',
  AI_NOT_CONFIGURED: 'notConfigured',
  AI_PAUSED_TODAY: 'pausedToday',
  AI_BUDGET_REACHED: 'budgetReached',
  CREDITS_EXHAUSTED: 'creditsExhausted',
  AI_BUSY: 'busy',
  API_KEY_REQUIRED: 'keyRequired',
  AI_INPUT_TOO_LARGE: 'inputTooLarge',
  PAYLOAD_TOO_LARGE: 'inputTooLarge',
  AI_FAILED: 'failed',
  RATE_LIMITED: 'tooFast',
  UNAUTHORIZED: 'sessionEnded',
  SESSION_ENDED: 'sessionEnded',
  SESSION_CHANGED: 'sessionEnded',
  SESSION_INVALID: 'sessionEnded',
  ACCOUNT_NOT_FOUND: 'sessionEnded',
  UNSAFE_BASE_URL: 'unsafeAddress',
  OFFLINE: 'offline',
  TIMEOUT: 'timeout',
  UNEXPECTED_ANSWER: 'unreadable',
};

/** The key in `credits.errors` for a code of the server. */
export function aiErrorKey(code: string): string {
  return KEYS[code] ?? 'general';
}

export interface AiErrorMessage {
  key: string;
  /** When it ends by itself, for the message's `{time}`. */
  time: string | null;
}

export function aiErrorMessage({ code, resumesAt }: Pick<AiFailure, 'code' | 'resumesAt'>): AiErrorMessage {
  if (code === 'CREDITS_EXHAUSTED' && resumesAt) return { key: 'freePaused', time: resumesAt };
  const isPause = code === 'AI_PAUSED_TODAY' || code === 'AI_BUDGET_REACHED';
  if (isPause && !resumesAt) return { key: 'pausedForNow', time: null };
  return { key: aiErrorKey(code), time: isPause ? resumesAt : null };
}

/** Refusals that come before a credit is taken. Any other failure may have cost one. */
const TAKES_NONE = new Set([
  'REGISTRATION_REQUIRED', 'EMAIL_NOT_VERIFIED', 'AI_NOT_CONFIGURED', 'AI_PAUSED_TODAY', 'AI_BUDGET_REACHED',
  'CREDITS_EXHAUSTED', 'AI_BUSY', 'API_KEY_REQUIRED', 'AI_INPUT_TOO_LARGE', 'PAYLOAD_TOO_LARGE', 'RATE_LIMITED',
  'UNAUTHORIZED', 'SESSION_ENDED', 'SESSION_CHANGED', 'SESSION_INVALID', 'SIGNING_IN', 'ACCOUNT_NOT_FOUND',
  'AUTH_UNAVAILABLE', 'CSRF_FORBIDDEN', 'INVALID_JSON', 'VALIDATION_FAILED', 'EMPTY_MESSAGES',
]);

const isDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** Reads errors by shape, so an `ApiError` fits; one without a status means that no whole answer came. */
export function failureFrom(error: unknown, provider: AiProvider, seen: CreditsOverview | null): AiFailure {
  const { status, name, code: given, meta } = (error ?? {}) as {
    status?: number;
    name?: string;
    code?: unknown;
    meta?: Record<string, unknown>;
  };
  const isAnswered = typeof status === 'number';
  // A TypeError is what a failed fetch throws; anything else is an answer that could not be read.
  const code = isAnswered
    ? String(given)
    : ({ AbortError: 'TIMEOUT', TypeError: 'OFFLINE' }[name ?? ''] ?? 'UNEXPECTED_ANSWER');

  let credit: CreditOutcome | undefined;
  if (provider === 'ezcv') {
    const told = meta?.credit;
    if (told === 'spent' || told === 'returned') credit = told;
    else credit = isAnswered && TAKES_NONE.has(code) ? 'none' : 'checking';
  }
  return { code, provider, resumesAt: isDate(meta?.resumesAt) ? meta.resumesAt : null, credit, seen };
}
