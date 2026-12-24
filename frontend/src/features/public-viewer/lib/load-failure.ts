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

/** Message key for a password attempt that did not open the document. */
export function gateErrorKey(err: unknown) {
  if (err instanceof ApiError && err.status === 429) return 'tooManyAttempts';
  const kind = loadFailureKind(err);
  if (kind === 'password') return 'incorrectPassword';
  return kind === 'not-found' ? 'notFoundError' : 'networkDesc';
}

/** The API puts the locked document's title in the error body. */
export function lockedTitle(err: unknown, slug: string): string {
  const body = err instanceof ApiError ? (err.details as { title?: unknown } | undefined) : undefined;
  return typeof body?.title === 'string' && body.title ? body.title : slug;
}

interface LocalShare {
  slug: string;
  isPublic: boolean;
  hasSharePassword: boolean;
  deletedAt?: string | null;
}

/**
 * The copy on this device that may stand in for an unreachable or unknown document. A protected
 * one never does: its password cannot be checked here.
 */
export function localCopyFor<T extends LocalShare>(docs: readonly T[], slug: string): T | undefined {
  return docs.find((d) => d.slug === slug && d.isPublic && !d.deletedAt && !d.hasSharePassword);
}
