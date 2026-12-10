/**
 * @file route.ts
 * @description BFF Route Handler for Silent Token Refresh (POST /api/auth/refresh).
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { AuthResponseSchema } from '@/contracts/auth.contract';
import { extractForwardedClientIp, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { setAuthCookies, clearAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, BACKEND_API_URL } from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { code: 'CSRF_FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 }
    );
  }

  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;

  if (!refreshToken) {
    await clearAuthCookies();
    return NextResponse.json(
      { code: 'UNAUTHORIZED', message: 'No refresh token provided' },
      { status: 401 }
    );
  }

  try {
    let newAuth;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const clientIp = extractForwardedClientIp(request.headers);
      if (clientIp) {
        headers['X-Forwarded-For'] = clientIp;
      }
      const upstream = await fetch(`${BACKEND_API_URL}/auth/refresh`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (!upstream.ok) {
        if (upstream.status === 429) {
          return NextResponse.json(
            { code: 'RATE_LIMITED', message: 'Too many token refresh attempts; please wait' },
            { status: 429 }
          );
        }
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

    const rememberCookie = cookieStore.get('ezcv_remember')?.value;
    const rememberMe = newAuth.user.isAnonymous
      ? rememberCookie !== '0'
      : rememberCookie === '1';

    await setAuthCookies(
      newAuth.accessToken,
      newAuth.refreshToken,
      {
        id: newAuth.user.id,
        username: newAuth.user.username,
        name: newAuth.user.name,
        email: newAuth.user.email ?? '',
        isAnonymous: newAuth.user.isAnonymous,
      },
      { rememberMe }
    );

    return NextResponse.json({ success: true });
  } catch {
    await clearAuthCookies();
    return NextResponse.json(
      { code: 'REFRESH_EXPIRED', message: 'Token refresh failed' },
      { status: 401 }
    );
  }
}
