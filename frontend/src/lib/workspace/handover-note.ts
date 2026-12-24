/**
 * A note for the other tabs of this browser: somebody signed in, and this became of the guest's
 * work. An editor that is still open on that work reads it before it writes anything, so nothing
 * depends on a tab being told in time. It holds ids only, and no account after a sign-out.
 */

import { GUEST_CHOICE_KEY, registerWorkspaceCleanupHook } from './storage.ts';
import { readLocalJson, writeLocalJson } from './types.ts';

const NOTE_KEY = 'ezcv_handover_v1';

export interface Handover {
  id: string;
  /** `null`: nobody was asked, and the work stays the guest's. */
  kept: boolean | null;
  /** Who has the work now; null once they signed out, which deletes it. */
  account: { id: string; rememberMe: boolean } | null;
  /** The guest's id on the server, if they had a session. */
  guestId: string | null;
  /** The documents the server did not have. The tab that signed in sends them, under new ids. */
  waiting: string[];
  at: number;
}

export const readHandover = (): Handover | null => readLocalJson<Handover | null>(NOTE_KEY, null);

/** `false` when the browser did not keep it. */
export function writeHandover(handover: Handover): boolean {
  writeLocalJson(NOTE_KEY, handover);
  return readHandover()?.id === handover.id;
}

// Signing out deletes everybody's work here, a guest's too.
registerWorkspaceCleanupHook((whose) => {
  const note = readHandover();
  if (whose === 'guest' || !note?.account) return;
  writeHandover({ ...note, kept: false, account: null, guestId: null, waiting: [] });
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
  const note = readHandover();
  return Boolean(note?.kept && note.waiting.includes(documentId) && Date.now() - note.at < SENDING_MS);
}
