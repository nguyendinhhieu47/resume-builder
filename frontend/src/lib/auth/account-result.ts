/** The extra fields the backend puts beside an error code. */
export interface AccountErrorMeta {
  /** With CODE_INVALID. */
  attemptsLeft?: number;
  /** With CODE_COOLDOWN and EMAIL_DAILY_LIMIT. */
  retryAfterSeconds?: number;
}

/** What an account Server Action answers: the data, or the backend's error code. */
export type AccountResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; code: string; meta: AccountErrorMeta };

/** An answer that is a refusal. */
export type AccountRefusal = Extract<AccountResult<unknown>, { ok: false }>;

/** Our own code for a backend that cannot be reached or does not answer in time. */
export const SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE';

export const unavailableResult = { ok: false, code: SERVICE_UNAVAILABLE, meta: {} } as const;
