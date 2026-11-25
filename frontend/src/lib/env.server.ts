import 'server-only';

/**
 * Centralized server-side environment & security helpers.
 */

export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const BACKEND_API_URL = (
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:8080/api/v1'
).replace(/\/+$/, '');

/**
 * Offline mock authentication is strictly opt-in via NEXT_PUBLIC_USE_MOCK=true
 * (or in local development when explicitly requested), never silently active in production.
 */
export const ALLOW_OFFLINE_MOCK_AUTH =
  !IS_PRODUCTION && process.env.NEXT_PUBLIC_USE_MOCK === 'true';

export function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || '';
  return new TextEncoder().encode(secret);
}

/**
 * Prevents Open Redirect vulnerabilities by ensuring redirect targets are relative app paths.
 */
export function sanitizeInternalRedirect(target?: string, fallback = '/dashboard'): string {
  if (!target) return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}
