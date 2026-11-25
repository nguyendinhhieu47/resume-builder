/**
 * @file auth.action.ts
 * @description Server Actions for authentication lifecycle (Login, Register, Logout).
 */

'use server';

import { redirect } from 'next/navigation';

import {
  AuthResponseSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
} from '@/contracts/auth.contract';
import { setAuthCookies, clearAuthCookies } from '@/lib/auth/session';
import {
  ALLOW_OFFLINE_MOCK_AUTH,
  BACKEND_API_URL,
  sanitizeInternalRedirect,
} from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export interface LoginActionParams {
  email: string;
  password: string;
  redirectTo?: string;
}

export interface RegisterActionParams {
  name: string;
  email: string;
  password: string;
  redirectTo?: string;
}

export interface AuthActionResult {
  success: boolean;
  error?: string;
}

async function callBackendAuth(
  path: '/auth/login' | '/auth/register',
  payload: Record<string, string>
) {
  try {
    const res = await fetch(`${BACKEND_API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    const slug = (payload.email || 'guest')
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return {
      ok: true as const,
      data: {
        ...mock,
        user: {
          ...mock.user,
          name: payload.name || mock.user.name,
          email: payload.email || mock.user.email,
          username: slug || 'alex-mercer',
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

  const res = await callBackendAuth('/auth/login', {
    email: validation.data.email,
    password: validation.data.password,
  });

  if (!res.ok) {
    return { success: false, error: res.error };
  }

  await setAuthCookies(res.data.accessToken, res.data.refreshToken, {
    id: res.data.user.id,
    username: res.data.user.username,
    name: res.data.user.name,
    email: res.data.user.email,
  });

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

  const res = await callBackendAuth('/auth/register', {
    name: validation.data.name,
    email: validation.data.email,
    password: validation.data.password,
  });

  if (!res.ok) {
    return { success: false, error: res.error };
  }

  await setAuthCookies(res.data.accessToken, res.data.refreshToken, {
    id: res.data.user.id,
    username: res.data.user.username,
    name: res.data.user.name,
    email: res.data.user.email,
  });

  redirect(sanitizeInternalRedirect(params.redirectTo, '/dashboard'));
}

export async function logoutAction(): Promise<void> {
  await clearAuthCookies();
  redirect('/login');
}
