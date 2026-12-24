/**
 * A note for the other tabs of this browser: somebody signed in, and this became of the guest's
 * work. An editor that is still open on that work reads it before it writes anything, so nothing
 * depends on a tab being told in time. There is one, of the last guest: whoever misses it finds
 * out from the guest's id (`guest-identity.ts`) that their work has ended.
 */

import { beginGuest, markTabGuest, readTabGuest, replaceGuest } from './guest-identity.ts';
import { listScopeKeys, removeScopeKey } from './scope-storage.ts';
import { getGuestScope, GUEST_CHOICE_KEY, registerWorkspaceCleanupHook } from './storage.ts';
import { readLocalJson, writeLocalJson } from './types.ts';

const NOTE_KEY = 'ezcv_handover_v1';

export interface Handover {
  /** The guest it was, by the id of this browser. */
  guest: string;
  kept: boolean;
  /** Who signed in, and has the work now if it was kept. */
  account: { id: string; rememberMe: boolean };
  /** The guest's id on the server, if they had a session. */
  guestId: string | null;
  /** The documents the server did not have. The tab that signed in sends them, under new ids. */
  waiting: string[];
  at: number;
}

export const readHandover = (): Handover | null => readLocalJson<Handover | null>(NOTE_KEY, null);
export const writeHandover = (handover: Handover): void => writeLocalJson(NOTE_KEY, handover);

// Signing out deletes everybody's work here, a guest's too, and leaves no word of who it was.
registerWorkspaceCleanupHook((whose, { isElsewhere }) => {
  if (whose === 'everyone' && !isElsewhere) window.localStorage.removeItem(NOTE_KEY);
});

/**
 * Whose the guest's work is that this tab opens now, while no account is here. In shared computer
 * mode the tab can still hold that of a guest who is gone: it is taken away, unless it waits for
 * the account it goes to.
 */
export function openGuestWork(): string | null {
  if (typeof window === 'undefined') return null;
  // Not all of it fitted into an account that has left since: who goes on here is somebody new.
  if (readHandover()?.guest === beginGuest()) replaceGuest();
  const now = beginGuest();
  const mine = readTabGuest() ?? now;
  if (mine === now || readHandover()?.guest === mine) return mine;
  const scope = getGuestScope();
  for (const key of listScopeKeys(scope)) removeScopeKey(scope, key);
  markTabGuest(now);
  return now;
}

/** A sign-in takes less; the tab it ran in may have been closed. */
const SIGNING_IN_MS = 60_000;

/**
 * Whether somebody is signing in, in any tab. The server moves or deletes the guest's work before
 * this browser knows who is here. What is sent as the guest then looks deleted, or starts another
 * guest whose session takes the place of the new one.
 */
export function isSigningIn(): boolean {
  const at = readLocalJson<{ at?: number } | null>(GUEST_CHOICE_KEY, null)?.at ?? 0;
  return Math.abs(Date.now() - at) < SIGNING_IN_MS;
}

/** How long the tab that signed in is given to send a document. */
const SENDING_MS = 60_000;

/** Whether the document is about to get its id from another tab. */
export function isSentElsewhere(documentId: string): boolean {
  const note = readHandover();
  return Boolean(note?.kept && note.waiting.includes(documentId) && Date.now() - note.at < SENDING_MS);
}
