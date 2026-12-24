/**
 * @file reset-progress.ts
 * @description How far a forgotten-password request has come. Kept in this tab's session storage,
 * so that a reload (a phone does one after a visit to the mail app) returns to the same step, and
 * the address never appears in the URL.
 */

export interface ResetProgress {
  email: string;
  /** When the code was asked for, on this browser's clock; null on the first step. */
  sentAt: number | null;
}

export const EMPTY_PROGRESS: ResetProgress = { email: '', sentAt: null };

/** How long the server accepts a code. */
const CODE_VALID_MS = 30 * 60 * 1000;

export function parseProgress(raw: string | null, now: number): ResetProgress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const stored = JSON.parse(raw) as Partial<ResetProgress> | null;
    if (typeof stored?.email !== 'string') return EMPTY_PROGRESS;
    const isLive = typeof stored.sentAt === 'number' && now - stored.sentAt < CODE_VALID_MS;
    return { email: stored.email, sentAt: isLive ? stored.sentAt! : null };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function codeSent(email: string, now: number): ResetProgress {
  return { email, sentAt: now };
}

/** The address typed in the sign-in form. A code already on its way to it stays usable. */
export function startWithEmail(progress: ResetProgress, typed: string): ResetProgress {
  const email = typed.trim();
  if (!email || email.toLowerCase() === progress.email.toLowerCase()) return progress;
  return { email, sentAt: null };
}
