/**
 * @file index.ts
 * @description Public API barrel export for the auth library module.
 *
 * This file serves as the single entry point for all auth-related utilities.
 * External modules should only import from this file:
 *
 * ```ts
 * import { setAuthCookies, clearAuthCookies } from '@/lib/auth';
 * ```
 *
 * NOTE: Since the underlying modules use `import 'server-only'`,
 * these exports can only be used in Server Components, Server Actions,
 * and Route Handlers. Attempting to import in a 'use client' component
 * will cause a build-time error.
 *
 * @see src/lib/auth/session.ts for cookie management
 */

export { setAuthCookies, clearAuthCookies } from './session';
