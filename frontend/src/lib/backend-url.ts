/**
 * @file backend-url.ts
 * @description Server-side base URL of the Go API. The browser never uses this: it calls the
 * same-origin relative `/api/v1`. `BACKEND_ORIGIN` comes from the Vercel service binding in
 * production or from the environment locally (compose sets `http://backend:8080`).
 */

const FALLBACK_BACKEND_API_URL = 'http://localhost:8080/api/v1';

export function backendApiUrl(): string {
  const origin = process.env.BACKEND_ORIGIN;
  if (!origin) return FALLBACK_BACKEND_API_URL;
  try {
    return new URL('/api/v1', origin).toString();
  } catch {
    return FALLBACK_BACKEND_API_URL;
  }
}
