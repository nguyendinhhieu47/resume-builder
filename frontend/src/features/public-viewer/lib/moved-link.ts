/**
 * @file moved-link.ts
 * @description A link with a username its owner has given up: where it points now, and the memory
 * that keeps the viewer from going round in circles.
 */

import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from '../../../contracts/auth.contract.ts';
import { ApiError } from '../../../lib/api-client.ts';

interface Address {
  pathname: string;
  search: string;
  hash: string;
}

/** The server's answer goes into an address, so only what can be a username does. */
function newUsername(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 404 || error.code !== 'USERNAME_CHANGED') return null;
  const { username } = (error.details ?? {}) as { username?: unknown };
  if (typeof username !== 'string') return null;
  const isUsername =
    username.length >= USERNAME_MIN_LENGTH && username.length <= USERNAME_MAX_LENGTH && USERNAME_PATTERN.test(username);
  return isUsername ? username : null;
}

/** `/r/<new username>/<slug>` with the query and hash of `here`, or `null` to stay. */
export function movedLink(error: unknown, { pathname, search, hash }: Address): string | null {
  const username = newUsername(error);
  const [, route, current, slug] = pathname.split('/');
  if (!username || route !== 'r' || !slug || username === current) return null;
  return `/r/${username}/${slug}${search}${hash}`;
}

const KEY = 'ezcv_moved_to';

type MoveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** `storage` is a function: even reading `sessionStorage` can throw. */
export function createMoveMemory(storage: () => MoveStorage) {
  let arrival: string | null = null;

  const kept = () => {
    try {
      return storage().getItem(KEY);
    } catch {
      return null;
    }
  };

  return {
    /** Whether this address was reached by moving: another move from it would be a second one. */
    hasArrivedAt: (pathname: string) => arrival === pathname || kept() === pathname,
    /** Returns whether a full page load will still know it. */
    remember(pathname: string): boolean {
      arrival = pathname;
      try {
        storage().setItem(KEY, pathname);
        return true;
      } catch {
        return false;
      }
    },
    /** The address has answered for itself, so a later visit starts afresh. */
    settle(pathname: string): void {
      if (arrival === pathname) arrival = null;
      try {
        if (storage().getItem(KEY) === pathname) storage().removeItem(KEY);
      } catch {
        // Nothing was kept.
      }
    },
  };
}
