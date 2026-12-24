/**
 * @file load-failure.ts
 * @description What the public viewer shows when the shared document cannot be loaded.
 */

import { ApiError } from '../../../lib/api-client.ts';

export type LoadFailureKind = 'not-found' | 'password' | 'network';

/** Only the API's own answer counts as "not found" or "locked"; any other failure can be retried. */
export function loadFailureKind(err: unknown): LoadFailureKind {
  if (err instanceof ApiError) {
    if (err.status === 404) return 'not-found';
    if (err.status === 403) return 'password';
  }
  return 'network';
}

/** Why a retry is worth it: the connection is blamed only when no answer came at all. */
export function retryMessageKey(err: unknown) {
  const noAnswer =
    err instanceof TypeError || (err instanceof DOMException && err.name === 'TimeoutError');
  return noAnswer ? 'networkDesc' : 'busyDesc';
}

/** Message key for a password attempt that did not open the document. */
export function gateErrorKey(err: unknown) {
  if (loadFailureKind(err) === 'password') return 'incorrectPassword';
  if (err instanceof ApiError && err.status === 429) return 'tooManyAttempts';
  return retryMessageKey(err);
}

/** The API puts the locked document's title in the error body. */
export function lockedTitle(err: unknown, slug: string): string {
  const body = err instanceof ApiError ? (err.details as { title?: unknown } | undefined) : undefined;
  return typeof body?.title === 'string' && body.title ? body.title : slug;
}

interface LocalShare {
  slug: string;
  ownerUsername?: string;
  isPublic: boolean;
  hasSharePassword: boolean;
  deletedAt?: string | null;
}

/**
 * The copy on this device that may stand in for an unreachable or unknown document. A protected
 * one never does: its password cannot be checked here. Documents the API returned carry no owner;
 * they are the signed-in user's, as in the share link the dashboard builds.
 */
export function localCopyFor<T extends LocalShare>(
  docs: readonly T[],
  slug: string,
  username: string,
  signedInAs?: string
): T | undefined {
  return docs.find(
    (d) =>
      d.slug === slug &&
      (d.ownerUsername || signedInAs) === username &&
      d.isPublic &&
      !d.deletedAt &&
      !d.hasSharePassword
  );
}
