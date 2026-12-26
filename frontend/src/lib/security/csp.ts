/**
 * @file csp.ts
 * @description Pure builders for the per-request nonce CSP and the static security headers.
 */

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  connectOrigins: string[];
}

export function buildCsp({ nonce, isDev, connectOrigins }: CspOptions): string {
  const scriptSrc = [
    "script-src 'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    "'wasm-unsafe-eval'",
    isDev ? "'unsafe-eval'" : '',
  ]
    .filter(Boolean)
    .join(' ');

  const connectSrc = [
    "connect-src 'self' blob: data:",
    ...connectOrigins,
    isDev ? 'http://localhost:8080 ws://localhost:3000' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return [
    "default-src 'self'",
    scriptSrc,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https:",
    connectSrc,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/** The same for every address, so `next.config.ts` sets them on what the proxy does not see, too. */
export const STATIC_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-DNS-Prefetch-Control': 'on',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
};

export function securityHeaders({
  csp,
  hsts,
}: {
  csp: string;
  hsts: boolean;
}): Record<string, string> {
  return {
    'Content-Security-Policy': csp,
    ...STATIC_SECURITY_HEADERS,
    ...(hsts ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  };
}
