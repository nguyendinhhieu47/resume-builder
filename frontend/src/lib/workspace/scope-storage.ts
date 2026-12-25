/**
 * Reads and writes one person's part of the browser storage. An account's data can be in either
 * storage, depending on what it answered to "remember me" the last time, and is found in both.
 */

import type { WorkspaceScope } from './storage.ts';

/** The storage in use, then the one an account uses with the other answer to "remember me". */
function storagesOf({ kind, storage }: WorkspaceScope): Storage[] {
  if (!storage) return [];
  if (kind === 'guest') return [storage];
  const { localStorage, sessionStorage } = window;
  return [storage, storage === localStorage ? sessionStorage : localStorage];
}

export function readScopeRaw(scope: WorkspaceScope, key: string): string | null {
  try {
    for (const storage of storagesOf(scope)) {
      const raw = storage.getItem(scope.prefix + key);
      if (raw !== null) return raw;
    }
  } catch {
    // Blocked storage.
  }
  return null;
}

export function readScopeJson<T>(scope: WorkspaceScope, key: string, fallback: T): T {
  const raw = readScopeRaw(scope, key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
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

export interface ScopeCopy {
  raw: string;
  /** Changes this copy where it is; `null` removes it. `false` when there is no room. */
  rewrite: (raw: string | null) => boolean;
}

/**
 * What is stored under a key, the storage in use first. An account can have two: a tab keeps its
 * own when the person signed in again in another tab, with another answer to "remember me".
 */
export function readScopeCopies(scope: WorkspaceScope, key: string): ScopeCopy[] {
  const name = scope.prefix + key;
  try {
    return storagesOf(scope).flatMap((storage) => {
      const stored = storage.getItem(name);
      if (stored === null) return [];
      const rewrite = (raw: string | null) => {
        try {
          if (raw === null) storage.removeItem(name);
          else storage.setItem(name, raw);
          return true;
        } catch {
          return false;
        }
      };
      return [{ raw: stored, rewrite }];
    });
  } catch {
    return [];
  }
}

export function removeScopeKey(scope: WorkspaceScope, key: string): void {
  try {
    for (const storage of storagesOf(scope)) storage.removeItem(scope.prefix + key);
  } catch {
    // Blocked storage.
  }
}
