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
