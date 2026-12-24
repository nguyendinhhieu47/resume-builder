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

const STORAGE_KEY = 'ezcv_password_reset';

export interface ResetProgressDeps {
  /** May throw where storage is blocked: the steps still work, only a reload starts over. */
  storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  now: () => number;
}

/** This tab's forgotten-password request, for everything on the page that shows it. */
export function createResetProgressStore({ storage, now }: ResetProgressDeps) {
  const listeners = new Set<() => void>();
  // What was read last: the same object while nothing changes, and all there is without storage.
  let current: ResetProgress | null = null;

  function read(): ResetProgress {
    if (!current) {
      let raw: string | null = null;
      try {
        raw = storage().getItem(STORAGE_KEY);
      } catch {
        // As above.
      }
      current = parseProgress(raw, now());
    }
    return current;
  }

  function write(next: ResetProgress): void {
    current = next;
    try {
      if (next.email) storage().setItem(STORAGE_KEY, JSON.stringify(next));
      else storage().removeItem(STORAGE_KEY);
    } catch {
      // As above.
    }
    listeners.forEach((listener) => listener());
  }

  return {
    read,
    write,
    /** Drops what is stored, while the page still shows its last step on the way to signing in. */
    forget(): void {
      try {
        storage().removeItem(STORAGE_KEY);
      } catch {
        // Nothing was stored either.
      }
    },
    /** Takes the address typed on another form along to the forgotten-password page. */
    carry(typed: string): void {
      // Read again: the page may have been open for longer than a code lives.
      current = null;
      write(startWithEmail(read(), typed));
    },
    subscribe(listener: () => void): () => void {
      // A page opened later in this tab judges anew whether the code can still work.
      if (listeners.size === 0) current = null;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
