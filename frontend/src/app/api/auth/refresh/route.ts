/**
 * @file route.ts
 * @description BFF Route Handler for Silent Token Refresh (POST /api/auth/refresh).
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { AuthResponseSchema } from '@/contracts/auth.contract';
import { setAuthCookies, clearAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, BACKEND_API_URL } from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;

  if (!refreshToken) {
    return NextResponse.json(
      { code: 'UNAUTHORIZED', message: 'No refresh token provided' },
      { status: 401 }
    );
  }

  try {
    let newAuth;
    try {
      const upstream = await fetch(`${BACKEND_API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (!upstream.ok) {
        await clearAuthCookies();
        return NextResponse.json(
          { code: 'REFRESH_EXPIRED', message: 'Session expired' },
          { status: 401 }
        );
      }
      newAuth = AuthResponseSchema.parse(await upstream.json());
    } catch {
      if (!ALLOW_OFFLINE_MOCK_AUTH) {
        return NextResponse.json(
          { code: 'AUTH_UNAVAILABLE', message: 'Authentication service is unavailable' },
          { status: 503 }
        );
      }
      newAuth = await loadMockAuth();
    }

    await setAuthCookies(newAuth.accessToken, newAuth.refreshToken, {
      id: newAuth.user.id,
      username: newAuth.user.username,
      name: newAuth.user.name,
      email: newAuth.user.email ?? '',
      isAnonymous: newAuth.user.isAnonymous,
    });

    return NextResponse.json({ success: true });
  } catch {
    await clearAuthCookies();
    return NextResponse.json(
      { code: 'REFRESH_EXPIRED', message: 'Token refresh failed' },
      { status: 401 }
    );
  }
}
