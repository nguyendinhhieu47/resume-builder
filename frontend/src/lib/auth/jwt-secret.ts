/**
 * @file jwt-secret.ts
 * @description Single reader of the JWT signing secret. Only `JWT_SECRET` is honoured.
 * Edge-safe (no server-only import) so proxy.ts can use it.
 */

export function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim() ?? '';
  return new TextEncoder().encode(secret);
}
