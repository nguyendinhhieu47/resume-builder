/**
 * Whose work an open editor holds. The session can end or change under it, and the repository
 * then goes on as whoever is there, starting a guest session if nobody is. An editor asks here
 * before it sends anything, and keeps its draft in the author's part of the browser storage.
 */

import { ApiError } from '../api-client.ts';
import { endedAccount } from '../auth/ended-session.ts';
import { getAccountScope, getWorkspaceScope, type WorkspaceScope } from './storage.ts';
import { readClientUserCookie } from './types.ts';

export { listScopeKeys, readScopeJson, removeScopeKey, writeScopeRaw } from './scope-storage.ts';

/**
 * `open`: the author is here, so work may be sent. `signed-out`: the author's session ended.
 * `other-account`: another account is signed in.
 */
export type WorkAccess = 'open' | 'signed-out' | 'other-account';

export interface WorkOwner {
  /** Whether the work was started without an account. */
  isGuest: boolean;
  access: () => WorkAccess;
  /** Where the author's data is kept, also while they are signed out. */
  scope: () => WorkspaceScope;
}

/**
 * Call it when a document is opened. One guest following another is the same person: a guest
 * cannot sign in again, so when their session runs out the browser goes on as a new guest. An
 * account is the same person only when it has the guest's id, which is what signing up gives it.
 * Where a session has just ended, also before a reload, the work is still that account's: what is
 * opened then waits for them to sign in, until somebody chooses to go on as a guest.
 */
export function createWorkOwner(): WorkOwner {
  // Asking also remembers who is here now, so that it is noticed when their session ends.
  const ended = endedAccount();
  const started = ended ? getAccountScope(ended) : getWorkspaceScope();
  const isGuest = started.kind === 'guest';
  let guestId: string | undefined;

  const access = (): WorkAccess => {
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
  return { isGuest, access, scope: () => (access() === 'open' ? getWorkspaceScope() : started) };
}

/** Rejects as a signed-out session does. Starting one takes time, in which somebody else can sign in. */
export function checkAuthor(owner: WorkOwner): void {
  if (owner.access() === 'open') return;
  throw new ApiError(401, 'SESSION_CHANGED', 'The author of this document is not signed in');
}
