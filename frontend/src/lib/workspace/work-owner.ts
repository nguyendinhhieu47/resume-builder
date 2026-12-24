/**
 * Whose work an open editor holds. The session can end or change under it, and the repository
 * then goes on as whoever is there, starting a guest session if nobody is. An editor asks here
 * before it sends anything, and keeps its draft in the author's part of the browser storage.
 */

import { ApiError } from '../api-client.ts';
import { endedAccount } from '../auth/ended-session.ts';
import { readDeviceGuest } from './guest-identity.ts';
import { openGuestWork, readHandover } from './handover-note.ts';
import { getAccountScope, getWorkspaceScope, type WorkspaceScope } from './storage.ts';
import { readClientUserCookie } from './types.ts';

export { listScopeKeys, readScopeJson, removeScopeKey, writeScopeRaw } from './scope-storage.ts';

/**
 * `open`: the author is here, so work may be sent. `signed-out`: the author's session ended.
 * `other-account`: another account is signed in. `discarded`: it was a guest's, and ended without
 * being kept, or nobody can say what became of it: it is written nowhere any more.
 */
export type WorkAccess = 'open' | 'signed-out' | 'other-account' | 'discarded';

export interface WorkOwner {
  /** Whether the work belongs to nobody's account. */
  readonly isGuest: boolean;
  access: () => WorkAccess;
  /** Where the author's data is kept, also while they are signed out. */
  scope: () => WorkspaceScope;
  /** What became of a guest's work, in any tab; null while it is still theirs. */
  handover: () => 'kept' | 'discarded' | null;
}

/** Reads find nothing here and writes fail. */
const NOWHERE: WorkspaceScope = { kind: 'user', prefix: '', storage: null };

/**
 * Call it when a document is opened. A guest whose session runs out goes on as a new guest of the
 * server, and is the same person as long as this browser's guest is (`guest-identity.ts`). An
 * account is the same person only when it has the guest's id, which is what signing up gives it, or
 * when the work of this very guest was kept in it: from then on the work is that account's.
 * Where a session has just ended, also before a reload, the work is still that account's: what is
 * opened then waits for them to sign in, until somebody chooses to go on as a guest.
 */
export function createWorkOwner(): WorkOwner {
  // Asking also remembers who is here now, so that it is noticed when their session ends.
  const ended = endedAccount();
  let started = ended ? getAccountScope(ended) : getWorkspaceScope();
  let isGuest = started.kind === 'guest';
  let guestId: string | undefined;
  const guest = isGuest ? openGuestWork() : null;
  let handover: 'kept' | 'discarded' | null = null;

  const follow = (): void => {
    if (!isGuest || handover) return;
    const note = readHandover();
    if (note?.guest === guest && note.kept) {
      handover = 'kept';
      started = getAccountScope(note.account);
      isGuest = false;
    } else if (note?.guest === guest || readDeviceGuest() !== guest) {
      handover = 'discarded';
    }
  };

  const access = (): WorkAccess => {
    follow();
    if (handover === 'discarded') return 'discarded';
    const user = readClientUserCookie();
    const now = getWorkspaceScope();
    if (isGuest) {
      if (now.kind === 'guest') {
        guestId = user?.id ?? guestId;
        return 'open';
      }
      return user?.id === guestId ? 'open' : 'other-account';
    }
    if (now.kind === 'guest') return 'signed-out';
    return now.prefix === started.prefix ? 'open' : 'other-account';
  };
  access();

  // While they are here, today's scope: "remember me" and shared computer mode change the storage.
  const scope = () => {
    const now = access();
    if (now === 'discarded') return NOWHERE;
    return now === 'open' ? getWorkspaceScope() : started;
  };
  return {
    get isGuest() {
      follow();
      return isGuest;
    },
    access,
    scope,
    handover: () => {
      follow();
      return handover;
    },
  };
}

/** Rejects as a signed-out session does. Starting one takes time, in which somebody else can sign in. */
export function checkAuthor(owner: WorkOwner): void {
  if (owner.access() === 'open') return;
  throw new ApiError(401, 'SESSION_CHANGED', 'The author of this document is not signed in');
}
