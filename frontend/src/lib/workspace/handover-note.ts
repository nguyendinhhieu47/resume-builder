/**
 * A note for the other tabs of this browser: somebody signed in, and this became of the guest's
 * work. An editor that is still open on that work reads it before it writes anything, so nothing
 * depends on a tab being told in time. It holds ids only, and no account after a sign-out.
 */

import { registerWorkspaceCleanupHook } from './storage.ts';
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

/** How long the tab that signed in is given to send a document. */
const SENDING_MS = 60_000;

/** Whether the document is about to get its id from another tab. */
export function isSentElsewhere(documentId: string): boolean {
  const note = readHandover();
  return Boolean(note?.kept && note.waiting.includes(documentId) && Date.now() - note.at < SENDING_MS);
}
