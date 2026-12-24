/**
 * @file auth.action.ts
 * @description Server Actions for authentication lifecycle (Login, Register, Logout)
 * including server-side forwarding of active guest tokens for upgrade or ownership merge.
 */

'use server';

import { cookies, headers as nextHeaders } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  AuthResponseSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
} from '@/contracts/auth.contract';
import { backendClientIpHeaders } from '@/lib/auth/security-helpers';
import { setAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, backendApiUrl } from '@/lib/env.server';
import { sanitizeInternalRedirect } from '@/lib/redirect';
import { loadMockAuth } from '@/mocks';

import { registerAccount, type AuthRequest } from '../lib/register-account';

export interface LoginActionParams {
  email: string;
  password: string;
  mergeGuest?: boolean;
  rememberMe?: boolean;
  redirectTo?: string;
}

export interface RegisterActionParams {
  name: string;
  email: string;
  password: string;
  /** The guest chose not to keep their work: it is deleted, and the account does not get it. */
  dropGuest?: boolean;
  rememberMe?: boolean;
  redirectTo?: string;
}

export interface AuthActionResult {
  success: boolean;
  error?: string;
}

async function callBackendAuth({ path, payload, asGuest }: AuthRequest) {
  try {
    const cookieStore = await cookies();
    const requestHeaders = await nextHeaders();
    const currentToken = cookieStore.get('access_token')?.value;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...backendClientIpHeaders(requestHeaders),
    };
    if (currentToken && asGuest) {
      headers.Authorization = `Bearer ${currentToken}`;
    }

    const res = await fetch(`${backendApiUrl()}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false as const,
        error: (json as { message?: string }).message || 'Invalid credentials',
      };
    }

    const parsed = AuthResponseSchema.safeParse(json);
    if (!parsed.success) {
      return { ok: false as const, error: 'Unexpected auth response from server' };
    }
    return { ok: true as const, data: parsed.data };
  } catch {
    if (!ALLOW_OFFLINE_MOCK_AUTH) {
      return { ok: false as const, error: 'Authentication service is currently unavailable' };
    }
    const mock = await loadMockAuth();
    const emailStr = typeof payload.email === 'string' ? payload.email : 'guest';
    const nameStr = typeof payload.name === 'string' ? payload.name : mock.user.name;
    const slug = emailStr
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return {
      ok: true as const,
      data: {
        ...mock,
        user: {
          ...mock.user,
          name: nameStr,
          email: emailStr || mock.user.email,
          username: slug || 'alex-mercer',
          isAnonymous: false,
        },
      },
    };
  }
}

export async function loginAction(params: LoginActionParams): Promise<AuthActionResult> {
  const validation = LoginRequestSchema.safeParse({
    email: params.email,
    password: params.password,
  });

  if (!validation.success) {
    const firstError = validation.error.issues[0]?.message ?? 'Invalid input data';
    return { success: false, error: firstError };
  }

  const res = await callBackendAuth({
    path: '/auth/login',
    payload: {
      email: validation.data.email,
      password: validation.data.password,
      ...(typeof params.mergeGuest === 'boolean' ? { mergeGuest: params.mergeGuest } : {}),
    },
    asGuest: true,
  });

  if (!res.ok) {
    return { success: false, error: res.error };
  }

  await setAuthCookies(
    res.data.accessToken,
    res.data.refreshToken,
    {
      id: res.data.user.id,
      username: res.data.user.username,
      name: res.data.user.name,
      email: res.data.user.email ?? '',
      isAnonymous: false,
    },
    { rememberMe: Boolean(params.rememberMe) }
  );

  redirect(sanitizeInternalRedirect(params.redirectTo, '/dashboard'));
}

export async function registerAction(params: RegisterActionParams): Promise<AuthActionResult> {
  const validation = RegisterRequestSchema.safeParse({
    name: params.name,
    email: params.email,
    password: params.password,
  });

  if (!validation.success) {
    const firstError = validation.error.issues[0]?.message ?? 'Invalid registration data';
    return { success: false, error: firstError };
  }

  const hasSession = (await cookies()).has('access_token');
  const res = await registerAccount(callBackendAuth, validation.data, {
    isGuestDropped: Boolean(params.dropGuest) && hasSession,
  });

  if (!res.ok) {
    return { success: false, error: res.error };
  }

  await setAuthCookies(
    res.data.accessToken,
    res.data.refreshToken,
    {
      id: res.data.user.id,
      username: res.data.user.username,
      name: res.data.user.name,
      email: res.data.user.email ?? '',
      isAnonymous: false,
    },
    { rememberMe: Boolean(params.rememberMe) }
  );

  redirect(sanitizeInternalRedirect(params.redirectTo, '/dashboard'));
}
