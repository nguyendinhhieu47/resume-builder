/**
 * @file api-client.ts
 * @description Unified HTTP client for Server Components and Client Components
 * with runtime Zod validation, request timeouts, and deduplicated silent 401 token refresh.
 *
 * Browsers call the Go API same-origin at `/api/v1` (cookies sent automatically, no
 * `Authorization` header). Server-side callers hit `backendApiUrl()` and forward the
 * user's `access_token` cookie as `Authorization: Bearer`.
 */

import { z } from 'zod';

import { backendApiUrl } from './backend-url.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface FetchOptions<T> extends Omit<RequestInit, 'body'> {
  body?: unknown;
  schema?: z.ZodType<T>;
  /** Used only when NEXT_PUBLIC_USE_MOCK=true outside production; never a silent error fallback. */
  mockData?: () => Promise<T>;
  timeoutMs?: number;
  skipAuthRefresh?: boolean;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}

/** Same-origin Go API prefix used by the browser. */
export const CLIENT_API_BASE_URL = '/api/v1';

function isMockEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK === 'true' && process.env.NODE_ENV !== 'production';
}

let refreshInFlight: Promise<boolean> | null = null;

async function trySilentClientRefresh(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!refreshInFlight) {
    refreshInFlight = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiClient<T>(
  endpoint: string,
  options: FetchOptions<T> = {}
): Promise<T> {
  const {
    body,
    schema,
    mockData,
    timeoutMs = 10000,
    skipAuthRefresh = false,
    headers,
    ...restConfig
  } = options;

  if (mockData && isMockEnabled()) {
    const rawMock = await mockData();
    return schema ? schema.parse(rawMock) : rawMock;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const isBrowser = typeof window !== 'undefined';
  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (!isBrowser) {
    const { cookies } = await import('next/headers');
    const accessToken = (await cookies()).get('access_token')?.value;
    if (accessToken) {
      requestHeaders.set('Authorization', `Bearer ${accessToken}`);
    }
  }

  const url = `${isBrowser ? CLIENT_API_BASE_URL : backendApiUrl()}${endpoint}`;
  const serializedBody =
    body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined;
  const init: RequestInit = {
    ...restConfig,
    headers: requestHeaders,
    body: serializedBody,
    credentials: 'include',
    signal: controller.signal,
  };

  try {
    let response = await fetch(url, init);

    // Silent token rotation when access_token expires on the client
    if (
      response.status === 401 &&
      isBrowser &&
      !skipAuthRefresh &&
      !endpoint.startsWith('/auth/')
    ) {
      const refreshed = await trySilentClientRefresh();
      if (refreshed) {
        response = await fetch(url, init);
      }
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw new ApiError(
        response.status,
        errorPayload.code || 'UNKNOWN_ERROR',
        errorPayload.message || response.statusText,
        errorPayload.details
      );
    }

    const data = await response.json();
    return schema ? schema.parse(data) : (data as T);
  } finally {
    clearTimeout(timeoutId);
  }
}
