/**
 * Notes for the other tabs of this browser: somebody signed in, and this became of the guest's
 * work. An editor that is still open on that work reads the note of its own guest before it writes
 * anything, so nothing depends on a tab being told in time. The note also says who the work is for
 * that did not fit into the account yet.
 */

import { GUEST_CHOICE_KEY, registerWorkspaceCleanupHook } from './storage.ts';
import { readLocalJson, writeLocalJson } from './types.ts';

/** One per guest, by their number in this browser. */
const NOTE_KEY = 'ezcv_handover_v1:';

export interface Handover {
  guest: number;
  kept: boolean;
  /** Who signed in, and has the work now if it was kept. */
  account: { id: string; rememberMe: boolean };
  /** The guest's id on the server, if they had a session. */
  guestId: string | null;
  /** The documents the server did not have. The tab that signed in sends them, under new ids. */
  waiting: string[];
  at: number;
}

export const readHandover = (guest: number): Handover | null =>
  readLocalJson<Handover | null>(`${NOTE_KEY}${guest}`, null);
export const writeHandover = (handover: Handover): void => writeLocalJson(`${NOTE_KEY}${handover.guest}`, handover);

function noteKeys(): string[] {
  try {
    const storage = window.localStorage;
    return Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '').filter((key) =>
      key.startsWith(NOTE_KEY),
    );
  } catch {
    return [];
  }
}

// Signing out deletes everybody's work here, a guest's too, and leaves no word of who it was.
registerWorkspaceCleanupHook((whose, { isElsewhere }) => {
  if (whose === 'everyone' && !isElsewhere) noteKeys().forEach((key) => window.localStorage.removeItem(key));
});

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
  return noteKeys().some((key) => {
    const note = readLocalJson<Handover | null>(key, null);
    return Boolean(note?.kept && note.waiting.includes(documentId) && Date.now() - note.at < SENDING_MS);
  });
}
