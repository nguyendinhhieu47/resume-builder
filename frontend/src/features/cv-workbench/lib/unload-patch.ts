/**
 * @file unload-patch.ts
 * @description Caps the body of keepalive saves (browsers reject keepalive bodies over ~64 KB).
 */

export const KEEPALIVE_BODY_LIMIT = 60_000;

function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/**
 * Returns the patch when it fits a keepalive request, else null (the caller then relies on the
 * local mirror, which is recovered on next load). Images are never stripped: the server PATCH
 * replaces content wholesale, so a stripped patch would delete the user's photo.
 */
export function buildUnloadPatch(patch: object): object | null {
  return jsonBytes(patch) <= KEEPALIVE_BODY_LIMIT ? patch : null;
}
