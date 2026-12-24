/**
 * Whose the guest's work in this browser is: a random id made here, which no server ever sees. The
 * guest the server knows can change when a session runs out; this one stays until the work ends,
 * because it was handed over or deleted. Then it is replaced, never only removed, so whatever is
 * still open in another tab can tell that it belongs to somebody who is gone.
 */

const DEVICE_KEY = 'ezcv_work_id_v1';
/** In shared computer mode a tab has a guest's part of its own, and this says whose. */
const TAB_KEY = 'ezcv_tab_work_id';

/** Only what the storage did not take (full or blocked): then this tab alone knows it. */
let unstored: string | null = null;

const read = (area: 'localStorage' | 'sessionStorage', key: string): string | null => {
  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
};

function storeDeviceGuest(id: string): void {
  unstored = null;
  try {
    window.localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // The id before it must not stay either: it would say that its guest is still here.
    unstored = id;
    try {
      window.localStorage.removeItem(DEVICE_KEY);
    } catch {
      // Blocked storage: other tabs cannot read it then.
    }
  }
}

/** The guest of this browser; null when nobody has begun yet. */
export const readDeviceGuest = (): string | null => read('localStorage', DEVICE_KEY) ?? unstored;
/** Whose the guest's part is that this tab uses. */
export const readTabGuest = (): string | null => read('sessionStorage', TAB_KEY) ?? readDeviceGuest();

/** The guest of this browser, who begins now if there is none. */
export function beginGuest(): string {
  const known = read('localStorage', DEVICE_KEY);
  if (known) return known;
  // No room for it until now, or wiped from outside: the tab still knows.
  const id = readTabGuest() ?? crypto.randomUUID();
  storeDeviceGuest(id);
  return id;
}

/** The guest's work has ended. */
export function replaceGuest(): void {
  storeDeviceGuest(crypto.randomUUID());
}

/** The tab gets a part of its own, or gives it up. Throws when the browser cannot store it. */
export function markTabGuest(id: string | null): void {
  if (id === null) window.sessionStorage.removeItem(TAB_KEY);
  else window.sessionStorage.setItem(TAB_KEY, id);
}
