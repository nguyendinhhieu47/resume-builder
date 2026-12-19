/**
 * @file import-idempotency.ts
 * @description Keeps one `Idempotency-Key` per guest document import run. Pure helpers (no
 * browser or Next.js imports) so the Node test runner can execute them directly.
 */

/** The key of an import run that has not succeeded yet, persisted across retries. */
export interface PendingImportKey {
  guestId: string;
  fingerprint: string;
  key: string;
}

/**
 * Returns the stored run when it is for the same guest and the same request body, so a retry
 * after a lost response replays the server's stored result instead of importing the documents
 * a second time. A different guest or body starts a new run with a fresh key (the server would
 * reject the old key for a different body anyway).
 */
export function resolveImportKey(
  stored: PendingImportKey | null,
  guestId: string,
  fingerprint: string,
  mintKey: () => string
): PendingImportKey {
  if (
    stored &&
    typeof stored.key === 'string' &&
    stored.key !== '' &&
    stored.guestId === guestId &&
    stored.fingerprint === fingerprint
  ) {
    return stored;
  }
  return { guestId, fingerprint, key: mintKey() };
}

/** Cheap deterministic fingerprint of a request body: FNV-1a 32-bit hash plus the length. */
export function payloadFingerprint(body: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) {
    hash ^= body.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16)}:${body.length}`;
}
