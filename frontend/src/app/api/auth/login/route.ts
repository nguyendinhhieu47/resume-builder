/**
 * @file route.ts
 * @description BFF Route Handler for User Authentication Login (POST /api/auth/login).
 */

import { NextResponse } from 'next/server';

import { AuthResponseSchema, LoginRequestSchema } from '@/contracts/auth.contract';
import { setAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, BACKEND_API_URL } from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export async function POST(request: Request) {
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

    let authData;
    try {
      const upstream = await fetch(`${BACKEND_API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.data),
        cache: 'no-store',
      });
      const json = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return NextResponse.json(
          {
            code: 'INVALID_CREDENTIALS',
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

    await setAuthCookies(authData.accessToken, authData.refreshToken, {
      id: authData.user.id,
      username: authData.user.username,
      name: authData.user.name,
      email: authData.user.email,
    });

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
