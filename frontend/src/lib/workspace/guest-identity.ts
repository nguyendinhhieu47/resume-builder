/**
 * Whose the guest's work in this browser is. The guests of a browser are counted, which no server
 * ever sees: the guest the server knows can change when a session runs out, this one stays until
 * the work ends, because it was handed over or deleted. The next number is then stored.
 *
 * Without a stored number it is the first guest, who also has everything from before they were
 * counted. So nothing is written when a guest begins, and two tabs that start or end the same
 * guest at the same moment agree. The number is in the keys of the guest's work.
 */

const NUMBER_KEY = 'ezcv_visitor_v1';
/** Data of old versions, without a person in its key, is this guest's too. */
export const FIRST_GUEST = 1;
const PREFIX = 'ezcv_guest';

/** Only what the storage did not take (full or blocked): then this tab alone knows it. */
let unstored = FIRST_GUEST;

/** The guest of this browser. */
export function currentGuest(): number {
  try {
    return Math.max(Number(window.localStorage.getItem(NUMBER_KEY)) || FIRST_GUEST, unstored);
  } catch {
    return unstored;
  }
}

/** The work of this guest has ended, here or in another tab. */
export function endGuest(guest: number): void {
  if (currentGuest() > guest) return;
  try {
    window.localStorage.setItem(NUMBER_KEY, String(guest + 1));
  } catch {
    unstored = guest + 1;
  }
}

export const guestPrefix = (guest: number): string => (guest === FIRST_GUEST ? `${PREFIX}:` : `${PREFIX}-${guest}:`);

/** Whose work a storage key holds; null when it is not a guest's. */
export function guestOfKey(key: string): number | null {
  const match = /^ezcv_guest(?:-(\d+))?:/.exec(key);
  return match && Number(match[1] ?? FIRST_GUEST);
}
