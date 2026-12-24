export type ExpiryState = { kind: 'never' | 'expired' } | { kind: 'days'; days: number };

const DAY_MS = 86_400_000;

/** How long a key still works. Days are rounded up: a key with 20 minutes left has "1 day". */
export function expiryState(expiresAt: string | null | undefined, now: Date): ExpiryState {
  if (!expiresAt) return { kind: 'never' };
  const left = Date.parse(expiresAt) - now.getTime();
  // An unreadable date gives NaN: better shown as expired than as lasting.
  return left > 0 ? { kind: 'days', days: Math.ceil(left / DAY_MS) } : { kind: 'expired' };
}
