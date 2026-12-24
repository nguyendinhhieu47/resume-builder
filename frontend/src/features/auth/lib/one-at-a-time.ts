import { unavailableResult, type AccountResult } from '../../../lib/auth/account-result.ts';

/**
 * Runs one account action at a time, however fast the presses come. The runner answers null when it
 * did nothing because one was running; a network failure is an answer like any other.
 * `onPending` hears what is running, and null when it has ended.
 */
export function createOneAtATime<Kind extends string>(onPending: (kind: Kind | null) => void) {
  // Rendered state alone would let a second press through before the next render.
  let isBusy = false;

  return async <T>(kind: Kind, action: () => Promise<AccountResult<T>>): Promise<AccountResult<T> | null> => {
    if (isBusy) return null;
    isBusy = true;
    onPending(kind);
    try {
      return await action();
    } catch {
      return unavailableResult;
    } finally {
      isBusy = false;
      onPending(null);
    }
  };
}
