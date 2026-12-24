/**
 * Whose work an open editor holds. The session can end or change under it, and the repository
 * then goes on as whoever is there, starting a guest session if nobody is. An editor asks here
 * before it sends anything, and keeps its draft in the author's part of the browser storage.
 */

import { getWorkspaceScope, type WorkspaceScope } from './storage.ts';
import { readClientUserCookie } from './types.ts';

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
 */
export function createWorkOwner(): WorkOwner {
  const started = getWorkspaceScope();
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

/** The storage in use, then the one an account uses with the other answer to "remember me". */
function storagesOf({ kind, storage }: WorkspaceScope): Storage[] {
  if (!storage) return [];
  if (kind === 'guest') return [storage];
  const { localStorage, sessionStorage } = window;
  return [storage, storage === localStorage ? sessionStorage : localStorage];
}

export function readScopeJson<T>(scope: WorkspaceScope, key: string, fallback: T): T {
  try {
    for (const storage of storagesOf(scope)) {
      const raw = storage.getItem(scope.prefix + key);
      if (raw !== null) return JSON.parse(raw) as T;
    }
  } catch {
    // Blocked storage or a broken value.
  }
  return fallback;
}

/** The keys in use, without the scope's prefix. */
export function listScopeKeys(scope: WorkspaceScope): string[] {
  try {
    return storagesOf(scope)
      .flatMap((storage) => Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? ''))
      .filter((key) => key.startsWith(scope.prefix))
      .map((key) => key.slice(scope.prefix.length));
  } catch {
    return [];
  }
}

/** `false` when the browser did not keep it (storage full or blocked). */
export function writeScopeRaw(scope: WorkspaceScope, key: string, raw: string): boolean {
  try {
    const [storage, ...others] = storagesOf(scope);
    if (!storage) return false;
    storage.setItem(scope.prefix + key, raw);
    // An older copy must not come back later.
    for (const other of others) other.removeItem(scope.prefix + key);
    return true;
  } catch {
    return false;
  }
}

export function removeScopeKey(scope: WorkspaceScope, key: string): void {
  try {
    for (const storage of storagesOf(scope)) storage.removeItem(scope.prefix + key);
  } catch {
    // Blocked storage.
  }
}
