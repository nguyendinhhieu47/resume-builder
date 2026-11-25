/**
 * @file api-client.ts
 * @description Unified HTTP client for Server Components and Client Components
 * with runtime Zod validation, request timeouts, and deduplicated silent 401 token refresh.
 */

import { z } from 'zod';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface FetchOptions<T> extends Omit<RequestInit, 'body'> {
  body?: unknown;
  schema?: z.ZodType<T>;
  mockData?: () => Promise<T>;
  timeoutMs?: number;
  skipAuthRefresh?: boolean;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
}

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === 'true';

const SERVER_BASE_URL = (
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:8080/api/v1'
).replace(/\/+$/, '');

const CLIENT_BASE_URL = '/api/proxy';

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

  if (USE_MOCK && mockData) {
    const rawMock = await mockData();
    return schema ? schema.parse(rawMock) : rawMock;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (typeof window === 'undefined') {
    const { cookies } = await import('next/headers');
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    if (cookieHeader) {
      requestHeaders.set('Cookie', cookieHeader);
    }
  }

  const resolvedBaseUrl = typeof window === 'undefined' ? SERVER_BASE_URL : CLIENT_BASE_URL;
  const serializedBody =
    body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined;

  try {
    let response = await fetch(`${resolvedBaseUrl}${endpoint}`, {
      ...restConfig,
      headers: requestHeaders,
      body: serializedBody,
      credentials: 'include',
      signal: controller.signal,
    });

    // Silent token rotation when access_token expires on the client
    if (
      response.status === 401 &&
      typeof window !== 'undefined' &&
      !skipAuthRefresh &&
      !endpoint.startsWith('/auth/')
    ) {
      const refreshed = await trySilentClientRefresh();
      if (refreshed) {
        response = await fetch(`${resolvedBaseUrl}${endpoint}`, {
          ...restConfig,
          headers: requestHeaders,
          body: serializedBody,
          credentials: 'include',
          signal: controller.signal,
        });
      }
    }

    if (!response.ok) {
      if (mockData && (response.status === 401 || response.status === 404)) {
        const fallback = await mockData();
        return schema ? schema.parse(fallback) : fallback;
      }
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
  } catch (err) {
    if (mockData && !(err instanceof ApiError) && !(err instanceof z.ZodError)) {
      const fallback = await mockData();
      return schema ? schema.parse(fallback) : fallback;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
