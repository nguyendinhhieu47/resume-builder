/**
 * @file index.ts
 * @description Public API barrel export for the auth library module.
 *
 * This file serves as the single entry point for all auth-related utilities.
 * External modules should only import from this file:
 *
 * ```ts
 * import { verifySession, setAuthCookies, clearAuthCookies } from '@/lib/auth';
 * ```
 *
 * NOTE: Since the underlying modules use `import 'server-only'`,
 * these exports can only be used in Server Components, Server Actions,
 * and Route Handlers. Attempting to import in a 'use client' component
 * will cause a build-time error.
 *
 * @see src/lib/auth/session.ts for cookie management
 * @see src/lib/auth/dal.ts for session verification
 */

export { setAuthCookies, clearAuthCookies } from './session';
export { verifySession } from './dal';
export type { VerifiedSession } from './dal';
