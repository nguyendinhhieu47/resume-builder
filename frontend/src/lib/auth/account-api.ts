/**
 * @file account-api.ts
 * @description Calls the Go API's account endpoints from Server Actions, with the session cookie
 * and the client's IP. Not a Server Action itself: exporting it from a 'use server' file would let
 * the browser call any path with it.
 */

import 'server-only';
import { cookies, headers } from 'next/headers';
import type { z } from 'zod';

import { unavailableResult, type AccountResult } from '@/lib/auth/account-result';
import { backendClientIpHeaders } from '@/lib/auth/security-helpers';
import { backendApiUrl } from '@/lib/env.server';

/** Above the backend's own limit for storing, sending and cleaning up a code (15 seconds). */
const TIMEOUT_MS = 20_000;

export interface AccountApiInit<T> {
  /** POST by default. */
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** Sent as JSON. */
  body?: Record<string, unknown>;
  /** Reads the answer; without it `data` is null, which fits the 202 and 204 endpoints. */
  schema?: z.ZodType<T>;
}

const number = (value: unknown) => (typeof value === 'number' ? value : undefined);

export async function callAccountApi<T = null>(
  path: string,
  { method = 'POST', body, schema }: AccountApiInit<T> = {}
): Promise<AccountResult<T>> {
  const requestHeaders: Record<string, string> = backendClientIpHeaders(await headers());
  const accessToken = (await cookies()).get('access_token')?.value;
  if (accessToken) requestHeaders.Authorization = `Bearer ${accessToken}`;
  if (body) requestHeaders['Content-Type'] = 'application/json';

  try {
    const res = await fetch(`${backendApiUrl()}${path}`, {
      method,
      headers: requestHeaders,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const error = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return {
        ok: false,
        code: typeof error.code === 'string' ? error.code : 'UNKNOWN_ERROR',
        meta: {
          attemptsLeft: number(error.attemptsLeft),
          retryAfterSeconds: number(error.retryAfterSeconds),
        },
      };
    }
    return { ok: true, data: schema ? schema.parse(await res.json()) : (null as T) };
  } catch {
    return unavailableResult;
  }
}
