import 'server-only';

/**
 * Centralized server-side environment & security helpers.
 */

export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/** Server-side Go API base URL (`${BACKEND_ORIGIN}/api/v1`); browsers use the relative `/api/v1`. */
export { backendApiUrl } from '@/lib/backend-url';

/**
 * Offline mock authentication is strictly opt-in via NEXT_PUBLIC_USE_MOCK=true
 * (or in local development when explicitly requested), never silently active in production.
 */
export const ALLOW_OFFLINE_MOCK_AUTH =
  !IS_PRODUCTION && process.env.NEXT_PUBLIC_USE_MOCK === 'true';

export { getJwtSecretBytes } from '@/lib/auth/jwt-secret';
