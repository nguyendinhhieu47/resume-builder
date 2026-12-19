/**
 * Pure security utilities for `/api/auth/*` route handlers and Server Actions.
 * Intentionally free of Next.js runtime/server-only imports so Node's native test runner can execute tests directly.
 */

import { createHmac } from 'node:crypto';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Must match `forwardedClientIPContext` in backend/internal/platform/ratelimit/forwarded.go. */
const CLIENT_IP_SIGNATURE_CONTEXT = 'ezcv-client-ip:v1:';

const SINGLE_IP = /^[0-9a-fA-F:.]{2,45}$/;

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
 * Headers that pass the real client IP to the Go API on server-side calls, so per-client rate
 * limits survive the Next.js hop. Only the Vercel-set `x-real-ip` is read, and only when
 * `TRUST_PROXY_HEADERS=true`; otherwise nothing is sent and the backend sees the server's IP.
 *
 * On Vercel the call goes through a service binding, where the platform rewrites `X-Real-IP` to
 * the frontend's egress address. The IP therefore also travels in `X-EzCV-Client-IP`, signed with
 * `JWT_SECRET` (`X-EzCV-Client-IP-Sig`), which the backend trusts only with a valid signature.
 */
export function backendClientIpHeaders(
  headers: Pick<Headers, 'get'>,
  env: Record<string, string | undefined> = process.env
): Record<string, string> {
  if (env.TRUST_PROXY_HEADERS !== 'true') return {};
  const realIp = headers.get('x-real-ip')?.trim();
  if (!realIp || !SINGLE_IP.test(realIp)) return {};
  const forwarded: Record<string, string> = { 'X-Real-IP': realIp };
  // Same raw value as the backend's cfg.JWTSecret (no trimming), or the signatures differ.
  const key = env.JWT_SECRET;
  if (key?.trim()) {
    forwarded['X-EzCV-Client-IP'] = realIp;
    forwarded['X-EzCV-Client-IP-Sig'] = createHmac('sha256', key)
      .update(CLIENT_IP_SIGNATURE_CONTEXT + realIp)
      .digest('hex');
  }
  return forwarded;
}
