/**
 * @file save-outcome.ts
 * @description Turns what happened to a save into what the user is told and what happens next.
 */

export type SaveStatus = 'saving' | 'saved' | 'local' | 'error';
export type SaveErrorKind = 'session' | 'other';

export interface SaveEvent {
  savedOnServer: boolean;
  /** Whether there is a server session (guest or registered) the CV could be saved to. */
  hasSession: boolean;
  /** The failed response's status, or null when no response came. */
  httpStatus: number | null;
  /** Whether a copy of this edit was really written in the browser. */
  stored: boolean;
}

export interface SaveOutcome {
  status: Exclude<SaveStatus, 'saving'>;
  errorKind: SaveErrorKind | null;
  /** Worth trying again without the user doing anything. */
  autoRetry: boolean;
  /** Someone else changed the document: the conflict banner asks the user. */
  conflict: boolean;
  /** The conflict was with our own earlier write; send the newest content again right away. */
  resend?: boolean;
}

const TRANSIENT_4XX = new Set([408, 429]);

function outcome(
  status: SaveOutcome['status'],
  over: Partial<Omit<SaveOutcome, 'status'>> = {}
): SaveOutcome {
  return { status, errorKind: null, autoRetry: false, conflict: false, ...over };
}

export function resolveSaveOutcome(event: SaveEvent): SaveOutcome {
  const { savedOnServer, hasSession, httpStatus, stored } = event;
  if (savedOnServer) return outcome('saved');
  if (httpStatus === 401) return outcome('error', { errorKind: 'session' });
  if (httpStatus === 409) {
    return stored
      ? outcome('local', { conflict: true })
      : outcome('error', { errorKind: 'other', conflict: true });
  }
  if (httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && !TRANSIENT_4XX.has(httpStatus)) {
    return outcome('error', { errorKind: 'other' });
  }
  if (!stored) return outcome('error', { errorKind: 'other', autoRetry: true });
  // Without a session this browser is the only place the CV lives.
  return hasSession ? outcome('local', { autoRetry: true }) : outcome('saved');
}

/** `settled` is the outcome for exactly the content on screen, or null when it was not tried yet. */
export function deriveSaveStatus(input: {
  dirty: boolean;
  busy: boolean;
  settled: SaveOutcome | null;
}): SaveStatus {
  if (input.busy) return 'saving';
  if (!input.dirty) return 'saved';
  return input.settled?.status ?? 'saving';
}

const FIRST_RETRY_MS = 15_000;
const MAX_RETRY_MS = 120_000;

export function nextRetryDelay(attempt: number): number {
  return Math.min(FIRST_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);
}
