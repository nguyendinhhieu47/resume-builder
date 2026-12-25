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
    const { origin, pathname } = new URL(trimmed, INTERNAL_ORIGIN);
    // `/.//evil.com` stays here, but its path alone, `//evil.com`, does not.
    if (origin !== INTERNAL_ORIGIN || pathname.startsWith('//')) return fallback;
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

/** The page to sign in on; `isReset` makes it say that the new password is set. */
export function loginPath(redirectTo: string, { isReset = false }: { isReset?: boolean } = {}): string {
  const params = new URLSearchParams({ redirectTo: sanitizeInternalRedirect(redirectTo) });
  if (isReset) params.set('reset', '1');
  return `/login?${params}`;
}

/** The page for a forgotten password, which leads back to signing in and on to `redirectTo`. */
export function forgotPasswordPath(redirectTo: string): string {
  return `/forgot-password?${new URLSearchParams({ redirectTo: sanitizeInternalRedirect(redirectTo) })}`;
}

/**
 * Where a signed-in person who opens a sign-in page goes. Pages judge by the `ezcv_user` cookie who
 * has to sign in: without a registered person in it, they would send this one straight back.
 */
export function pathWhenSignedIn(redirectTo: string | null, userCookie: string | undefined): string {
  try {
    const user = JSON.parse(userCookie ?? '') as { id?: unknown; isAnonymous?: unknown } | null;
    if (typeof user?.id === 'string' && !user.isAnonymous) return sanitizeInternalRedirect(redirectTo ?? undefined);
  } catch {
    // As without the cookie.
  }
  return '/dashboard';
}
