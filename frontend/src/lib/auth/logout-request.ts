/**
 * The server's side of signing out: ends the session on the backend, then clears its cookies.
 */

import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { backendClientIpHeaders, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { clearAuthCookies } from '@/lib/auth/session';
import { backendApiUrl } from '@/lib/env.server';

/** Whoever leaves does not wait longer for a backend that hangs. */
const BACKEND_TIMEOUT_MS = 5000;

export async function handleLogout(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ code: 'CSRF_FORBIDDEN', message: 'Cross-origin request rejected' }, { status: 403 });
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  const refreshToken = cookieStore.get('refresh_token')?.value;

  if (accessToken || refreshToken) {
    try {
      const upstream = await fetch(`${backendApiUrl()}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...backendClientIpHeaders(request.headers),
        },
        // The access token lasts 30 minutes, the session for weeks: only this one ends it for sure.
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
        cache: 'no-store',
        signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
      });
      if (!upstream.ok) console.warn(`[auth] logout: the backend answered ${upstream.status}`);
    } catch {
      // The cookies go even if the backend cannot be reached.
      console.warn('[auth] logout: the backend did not answer');
    }
  }

  await clearAuthCookies();
  return NextResponse.json({ success: true, message: 'Session cleared' });
}
