/** Cheap deterministic fingerprint of a request body: FNV-1a 32-bit hash plus the length. */
export function payloadFingerprint(body: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) {
    hash ^= body.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16)}:${body.length}`;
}
