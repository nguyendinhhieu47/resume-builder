/**
 * Pure security utilities for BFF route handlers and Server Actions.
 * Intentionally free of Next.js runtime/server-only imports so Node's native test runner can execute tests directly.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const ALLOWED_TOP_SEGMENTS = new Set([
  'health',
  'ai',
  'public',
  'auth',
  'cv',
  'documents',
  'applications',
  'agent',
  'events',
  'me',
]);

const IP_HEADER_CHARS = /^[0-9a-fA-F:.,\s]+$/;

function resolveExpectedHost(request: Request): string | null {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const rawHost = forwardedHost
    ? forwardedHost.split(',')[0]?.trim()
    : request.headers.get('host')?.trim();
  if (rawHost) {
    return rawHost.toLowerCase();
  }
  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Verifies same-origin guarantees on state-changing BFF requests to mitigate browser CSRF.
 */
export function isSameOriginRequest(request: Request): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const origin = request.headers.get('origin')?.trim();
  if (origin) {
    if (origin.toLowerCase() === 'null') {
      return false;
    }
    const expectedHost = resolveExpectedHost(request);
    if (!expectedHost) {
      return false;
    }
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer) {
    const expectedHost = resolveExpectedHost(request);
    if (!expectedHost) {
      return false;
    }
    try {
      return new URL(referer).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Validates and normalizes catch-all BFF proxy paths, enforcing strict allowlisting on `/auth/*`.
 */
export function validateProxyPath(segments: string[], method: string): string | null {
  if (segments.length === 0 || !ALLOWED_TOP_SEGMENTS.has(segments[0])) {
    return null;
  }

  for (const seg of segments) {
    if (
      !seg ||
      seg === '.' ||
      seg === '..' ||
      seg.includes('/') ||
      seg.includes('\\') ||
      seg.includes('\0')
    ) {
      return null;
    }
  }

  if (segments[0] === 'auth') {
    if (method.toUpperCase() !== 'GET') {
      return null;
    }
    const isMe = segments.length === 2 && segments[1] === 'me';
    const isGuestSummary =
      segments.length === 3 && segments[1] === 'guest' && segments[2] === 'summary';
    if (!isMe && !isGuestSummary) {
      return null;
    }
  }

  return '/' + segments.map((s) => encodeURIComponent(s)).join('/');
}

/**
 * Extracts a sanitized client IP header value to preserve per-client rate limiting across BFF hops.
 */
export function extractForwardedClientIp(
  headers: Pick<Headers, 'get'>
): string | null {
  const xff = headers.get('x-forwarded-for')?.trim();
  if (xff && IP_HEADER_CHARS.test(xff)) {
    return xff;
  }
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp && IP_HEADER_CHARS.test(realIp)) {
    return realIp;
  }
  return null;
}
