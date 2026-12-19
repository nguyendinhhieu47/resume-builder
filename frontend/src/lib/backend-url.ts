/**
 * @file backend-url.ts
 * @description Server-side base URL of the Go API. The browser never uses this: it calls the
 * same-origin relative `/api/v1`. `BACKEND_ORIGIN` comes from the Vercel service binding in
 * production or from the environment locally (compose sets `http://backend:8080`).
 */

const FALLBACK_BACKEND_API_URL = 'http://localhost:8080/api/v1';

let warnedFallback = false;

function fallback(reason: string): string {
  // In production the fallback cannot reach anything: say so once instead of failing silently.
  if (process.env.NODE_ENV === 'production' && !warnedFallback) {
    warnedFallback = true;
    console.warn(
      `[backend-url] BACKEND_ORIGIN is ${reason}; server-side API calls fall back to ${FALLBACK_BACKEND_API_URL}. ` +
        'Check the Vercel service binding (docs/05-dev-and-deploy.md section 6).'
    );
  }
  return FALLBACK_BACKEND_API_URL;
}

export function backendApiUrl(): string {
  const origin = process.env.BACKEND_ORIGIN;
  if (!origin) return fallback('not set');
  try {
    return new URL('/api/v1', origin).toString();
  } catch {
    return fallback('not a valid URL');
  }
}
