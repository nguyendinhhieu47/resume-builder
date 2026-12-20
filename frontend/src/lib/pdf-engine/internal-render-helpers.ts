/**
 * Pure server-side PDF rendering helpers (auth token derivation/verification, SSRF avatar guard, filename sanitization).
 * Intentionally free of `server-only` or `@/` imports so Node's native test runner can execute unit tests directly.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const INTERNAL_RENDER_CONTEXT = 'ezcv-internal-pdf-render';
const SAFE_DATA_IMAGE_URI = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URI_CHARS = 700_000;

/**
 * Derives the shared internal render token from explicit `internalSecret` or `HMAC-SHA256(jwtSecret)`.
 */
export function deriveInternalRenderToken(internalSecret: string, jwtSecret: string): string {
  const explicit = internalSecret.trim();
  if (explicit) return explicit;
  const fallbackKey = jwtSecret.trim();
  if (!fallbackKey) return '';
  return createHmac('sha256', fallbackKey).update(INTERNAL_RENDER_CONTEXT).digest('hex');
}

/**
 * Verifies the incoming `X-Internal-Render-Token` header in constant time.
 */
export function verifyInternalRenderToken(provided: string | null, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Allows only inline base64 raster image data URIs on server renders to block SSRF fetches.
 */
export function sanitizeServerAvatarDataUri(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URI_CHARS) {
    return undefined;
  }
  return SAFE_DATA_IMAGE_URI.test(trimmed) ? trimmed : undefined;
}

/**
 * Produces a safe ASCII PDF filename from a document slug or title.
 */
export function buildSafePdfFilename(
  slugOrTitle: string,
  docType: 'resume' | 'cover_letter'
): string {
  const clean = slugOrTitle
    .replace(/[đĐ]/g, 'd')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const fallback = docType === 'cover_letter' ? 'cover-letter' : 'resume';
  return `${clean || fallback}.pdf`;
}
