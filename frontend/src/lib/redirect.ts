/**
 * @file redirect.ts
 * @description Open-redirect guard for post-auth navigation targets. Pure (no server-only import)
 * so login/register pages, Server Actions and Node's test runner can all use it.
 */

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const INTERNAL_ORIGIN = 'http://internal.invalid';

/**
 * Returns `target` only when it is a same-app relative path; otherwise `fallback`.
 * Control characters are rejected because browsers strip them (`/\t/evil.com` → `//evil.com`).
 */
export function sanitizeInternalRedirect(target?: string, fallback = '/dashboard'): string {
  if (!target || CONTROL_CHARS.test(target)) return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  try {
    if (new URL(trimmed, INTERNAL_ORIGIN).origin !== INTERNAL_ORIGIN) return fallback;
  } catch {
    return fallback;
  }
  return trimmed;
}

/**
 * The confirm-your-email page, which goes on to `redirectTo` afterwards. `isSent: false` makes it
 * say that the email from registration did not go out.
 */
export function verifyEmailPath(redirectTo: string, { isSent = true }: { isSent?: boolean } = {}): string {
  const params = new URLSearchParams({ redirectTo });
  if (!isSent) params.set('sent', '0');
  return `/verify-email?${params}`;
}

/** The page that sells credits, which leads back to `from` afterwards. */
export function pricingPath(from: string): string {
  return `/pricing?${new URLSearchParams({ from: sanitizeInternalRedirect(from) })}`;
}

/** The page to register on, which goes on to `redirectTo` afterwards. */
export function registerPath(redirectTo: string): string {
  return `/register?${new URLSearchParams({ redirectTo: sanitizeInternalRedirect(redirectTo) })}`;
}
