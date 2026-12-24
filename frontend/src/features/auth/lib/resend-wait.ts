/**
 * @file resend-wait.ts
 * @description How long to wait before another code can be sent. The server decides; this only
 * keeps the button from inviting a press that would be refused.
 */

/** The server's wait between two emails. */
export const RESEND_WAIT_SECONDS = 60;

/**
 * When this browser may offer to send again, from the time the server gave (`resendAvailableAt`).
 * A browser clock that is behind would see a time far ahead; nobody waits longer than the server asks.
 */
export function availableFrom(serverTime: string | null | undefined, now: number): number {
  const time = serverTime ? Date.parse(serverTime) : NaN;
  if (Number.isNaN(time)) return 0;
  return Math.min(time, now + RESEND_WAIT_SECONDS * 1000);
}

export function secondsLeft(from: number, now: number): number {
  return Math.min(Math.max(Math.ceil((from - now) / 1000), 0), RESEND_WAIT_SECONDS);
}

/**
 * Where a wait was cut short because this browser's clock is behind: worked out again after a
 * reload, it would start anew.
 */
const STORAGE_KEY = 'ezcv_resend_from';

/** Remembers the waits that were cut short. `storage` may throw where it is blocked. */
export function createResendWaits(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  const cut = new Map<string, number>();

  function stored(serverTime: string): number | undefined {
    try {
      const kept = JSON.parse(storage().getItem(STORAGE_KEY) ?? 'null') as {
        availableAt?: unknown;
        from?: unknown;
      } | null;
      if (kept?.availableAt === serverTime && typeof kept.from === 'number') return kept.from;
    } catch {
      // Nothing usable stored.
    }
    return undefined;
  }

  return {
    /** Fixes the moment a wait ends, once for each time the server gives. */
    start(serverTime: string | null | undefined, now: number): void {
      if (!serverTime || cut.has(serverTime)) return;
      const known = stored(serverTime);
      if (known !== undefined) {
        cut.set(serverTime, known);
        return;
      }
      const from = availableFrom(serverTime, now);
      if (!(from < Date.parse(serverTime))) return;
      cut.set(serverTime, from);
      try {
        storage().setItem(STORAGE_KEY, JSON.stringify({ availableAt: serverTime, from }));
      } catch {
        // Without storage the wait is remembered for as long as this page.
      }
    },
    /** Only reads, so that it can be called while rendering. */
    from(serverTime: string | null | undefined, now: number): number {
      return (serverTime ? cut.get(serverTime) : undefined) ?? availableFrom(serverTime, now);
    },
  };
}
