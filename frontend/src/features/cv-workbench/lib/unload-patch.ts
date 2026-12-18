/**
 * @file unload-patch.ts
 * @description Caps the body of keepalive saves (browsers reject keepalive bodies over ~64 KB).
 */

export const KEEPALIVE_BODY_LIMIT = 60_000;

const IMAGE_KEYS = new Set(['avatar', 'photo']);

function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function stripImageDataUris(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripImageDataUris);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (IMAGE_KEYS.has(key) && typeof v === 'string' && v.startsWith('data:')) continue;
      out[key] = stripImageDataUris(v);
    }
    return out;
  }
  return value;
}

/**
 * Returns a patch safe to send with `keepalive`, or null when none fits (the caller then relies
 * on the local mirror). Stripped patches drop avatar/photo data URIs only; the next regular save
 * restores them.
 */
export function buildUnloadPatch(patch: object): object | null {
  if (jsonBytes(patch) <= KEEPALIVE_BODY_LIMIT) return patch;
  const stripped = stripImageDataUris(patch) as object;
  return jsonBytes(stripped) <= KEEPALIVE_BODY_LIMIT ? stripped : null;
}
