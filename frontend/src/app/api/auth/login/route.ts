/**
 * @file route.ts
 * @description BFF Route Handler for User Authentication Login (POST /api/auth/login).
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { AuthResponseSchema, LoginRequestSchema } from '@/contracts/auth.contract';
import { extractForwardedClientIp, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { setAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, BACKEND_API_URL } from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { code: 'CSRF_FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 }
    );
  }
  try {
    const rawBody = await request.json();
    const validation = LoginRequestSchema.safeParse(rawBody);

    if (!validation.success) {
      return NextResponse.json(
        {
          code: 'VALIDATION_FAILED',
          message: 'Invalid login parameters',
          details: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const currentAccessToken = cookieStore.get('access_token')?.value;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const clientIp = extractForwardedClientIp(request.headers);
    if (clientIp) {
      headers['X-Forwarded-For'] = clientIp;
    }
    if (currentAccessToken) {
      headers.Authorization = `Bearer ${currentAccessToken}`;
    }

    let authData;
    try {
      const upstream = await fetch(`${BACKEND_API_URL}/auth/login`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...validation.data,
          ...(typeof rawBody?.mergeGuest === 'boolean' ? { mergeGuest: rawBody.mergeGuest } : {}),
        }),
        cache: 'no-store',
      });
      const json = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return NextResponse.json(
          {
            code: (json as { code?: string }).code || 'INVALID_CREDENTIALS',
            message: (json as { message?: string }).message || 'Invalid email or password',
          },
          { status: upstream.status }
        );
      }
      authData = AuthResponseSchema.parse(json);
    } catch {
      if (!ALLOW_OFFLINE_MOCK_AUTH) {
        return NextResponse.json(
          { code: 'AUTH_UNAVAILABLE', message: 'Authentication service is unavailable' },
          { status: 503 }
        );
      }
      authData = await loadMockAuth();
    }

    const rememberMe = Boolean(rawBody?.rememberMe);
    await setAuthCookies(
      authData.accessToken,
      authData.refreshToken,
      {
        id: authData.user.id,
        username: authData.user.username,
        name: authData.user.name,
        email: authData.user.email ?? '',
        isAnonymous: authData.user.isAnonymous,
      },
      { rememberMe }
    );

    return NextResponse.json({
      success: true,
      user: authData.user,
    });
  } catch {
    return NextResponse.json(
      { code: 'AUTH_ERROR', message: 'Internal authentication error' },
      { status: 500 }
    );
  }
}
