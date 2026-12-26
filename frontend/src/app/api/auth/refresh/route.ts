/**
 * @file route.ts
 * @description BFF Route Handler for Silent Token Refresh (POST /api/auth/refresh) and signing out
 * (DELETE), which needs the refresh token too: its cookie is sent to this path only.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { AuthResponseSchema } from '@/contracts/auth.contract';
import { handleLogout } from '@/lib/auth/logout-request';
import { refreshFailureOutcome } from '@/lib/auth/refresh-failure';
import { backendClientIpHeaders, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { setAuthCookies, clearAuthCookies } from '@/lib/auth/session';
import { ALLOW_OFFLINE_MOCK_AUTH, backendApiUrl } from '@/lib/env.server';
import { loadMockAuth } from '@/mocks';

export async function DELETE(request: Request) {
  return handleLogout(request);
}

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
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...backendClientIpHeaders(request.headers),
      };
      const upstream = await fetch(`${backendApiUrl()}/auth/refresh`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (!upstream.ok) {
        const upstreamBody = await upstream.json().catch(() => ({}));
        const outcome = refreshFailureOutcome(upstream.status, (upstreamBody as { code?: unknown }).code);
        if (outcome === 'rate-limited') {
          return NextResponse.json(
            { code: 'RATE_LIMITED', message: 'Too many token refresh attempts; please wait' },
            { status: 429 }
          );
        }
        if (outcome === 'concurrent') {
          // Another tab rotated this token moments ago and already set fresh cookies; keep them.
          return NextResponse.json(
            { code: 'INVALID_TOKEN', message: 'Token was refreshed concurrently' },
            { status: 401 }
          );
        }
        // Handled like a network failure below: the cookies stay.
        if (outcome === 'unavailable') throw new Error(`refresh upstream ${upstream.status}`);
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
