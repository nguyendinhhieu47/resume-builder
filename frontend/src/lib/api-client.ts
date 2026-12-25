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

import { endedAccountId, rememberSender } from './auth/ended-session.ts';
import { clientRefreshOutcome, type ClientRefreshOutcome } from './auth/refresh-failure.ts';
import { backendApiUrl } from './backend-url.ts';
import { RETRY_DELAYS_MS, defaultSleep, shouldRetry } from './retry-policy.ts';
import { asGuestRequest } from './auth/session-lock.ts';
import { isSigningIn } from './workspace/handover-note.ts';
import { hasRegisteredSession } from './workspace/types.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  /** Backend request id (x-vercel-id or request id) for support and log correlation. */
  traceId?: string;
  /** What else the answer said beside its code, such as `resumesAt`. */
  meta: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    traceId?: string,
    meta: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.traceId = traceId;
    this.meta = meta;
  }
}

export interface FetchOptions<T> extends Omit<RequestInit, 'body'> {
  body?: unknown;
  schema?: z.ZodType<T>;
  /** Used only when NEXT_PUBLIC_USE_MOCK=true outside production; never a silent error fallback. */
  mockData?: () => Promise<T>;
  timeoutMs?: number;
  skipAuthRefresh?: boolean;
  /** Reads for the sign-in page, which are not in the way of a sign-in. */
  duringSignIn?: boolean;
  /** Sees the last response before its body is read, for its headers. */
  onResponse?: (response: Response) => void;
  /** Delay between retry attempts; injectable so tests do not wait. */
  sleep?: (ms: number) => Promise<void>;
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

/**
 * Well over the 10 s in which the backend takes a used refresh token once more: giving up that
 * soon and sending it again could end the session.
 */
const REFRESH_TIMEOUT_MS = 30_000;

/** Somebody is signing in, and no guest may change the session they are about to get. */
const isGuestInTheWay = () => !hasRegisteredSession() && isSigningIn();

let refreshInFlight: Promise<ClientRefreshOutcome> | null = null;

async function refresh(): Promise<ClientRefreshOutcome> {
  // Asked again here: a guest's refresh may have waited for a sign-in to begin.
  if (isGuestInTheWay()) return 'unavailable';
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    // The old refresh token is spent once this is sent, so leaving the page must not lose the answer.
    keepalive: true,
    signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
  });
  const body = res.ok ? {} : await res.json().catch(() => ({}));
  return clientRefreshOutcome(res.status, (body as { code?: unknown }).code);
}

/** Renews the access token; calls made while one is running share it. */
export async function refreshClientSession(): Promise<ClientRefreshOutcome> {
  if (typeof window === 'undefined') return 'refused';
  refreshInFlight ??= (hasRegisteredSession() ? refresh() : asGuestRequest(refresh))
    .catch((): ClientRefreshOutcome => 'unavailable')
    .finally(() => {
      refreshInFlight = null;
    });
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
    duringSignIn = false,
    onResponse,
    sleep = defaultSleep,
    headers,
    ...restConfig
  } = options;

  if (mockData && isMockEnabled()) {
    const rawMock = await mockData();
    return schema ? schema.parse(rawMock) : rawMock;
  }

  const isBrowser = typeof window !== 'undefined';
  if (isBrowser) endedAccountId();
  if (isBrowser && !duringSignIn && !endpoint.startsWith('/auth/') && isGuestInTheWay()) {
    // Not reachable for now: what was to be sent is kept here and sent by whoever has it then.
    throw new ApiError(503, 'SIGNING_IN', 'Somebody is signing in');
  }
  const isSenderHere = rememberSender();
  /** A request made by one person is never repeated in the name of another. */
  const checkSender = () => {
    if (!isSenderHere()) throw new ApiError(401, 'SESSION_CHANGED', 'Another account is signed in now');
  };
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
  };

  // Each attempt gets its own timeout; the timer of the last attempt also covers reading the body.
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const method = (init.method ?? 'GET').toUpperCase();
  const hasIdempotencyKey = requestHeaders.has('Idempotency-Key');

  const fetchWithRetry = async (): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await fetch(url, { ...init, signal: controller.signal });
      } catch (err) {
        const aborted = err instanceof Error && err.name === 'AbortError';
        if (
          !aborted &&
          shouldRetry({ method, networkError: true, hasIdempotencyKey, attempt })
        ) {
          await sleep(RETRY_DELAYS_MS[attempt]);
          checkSender();
          continue;
        }
        throw err;
      }
      if (shouldRetry({ method, status: response.status, networkError: false, hasIdempotencyKey, attempt })) {
        await response.body?.cancel().catch(() => {});
        await sleep(RETRY_DELAYS_MS[attempt]);
        checkSender();
        continue;
      }
      return response;
    }
  };

  try {
    let response = await fetchWithRetry();

    // Silent token rotation when access_token expires on the client
    if (
      response.status === 401 &&
      isBrowser &&
      !skipAuthRefresh &&
      !endpoint.startsWith('/auth/')
    ) {
      const outcome = await refreshClientSession();
      if (outcome === 'refreshed') {
        checkSender();
        response = await fetchWithRetry();
      } else if (outcome === 'unavailable') {
        // Not the 401: that reads as "signed out".
        throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Authentication service is unavailable');
      }
    }

    onResponse?.(response);
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw new ApiError(
        response.status,
        errorPayload.code || 'UNKNOWN_ERROR',
        errorPayload.message || response.statusText,
        errorPayload.details,
        typeof errorPayload.traceId === 'string' && errorPayload.traceId
          ? errorPayload.traceId
          : undefined,
        errorPayload
      );
    }

    const data = await response.json();
    return schema ? schema.parse(data) : (data as T);
  } finally {
    clearTimeout(timeoutId);
  }
}
