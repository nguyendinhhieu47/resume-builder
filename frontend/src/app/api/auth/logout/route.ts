/**
 * @file route.ts
 * @description BFF Route Handler for User Logout.
 *
 * Endpoint: POST /api/auth/logout
 * Revokes backend refresh tokens (best-effort) and clears all auth/session cookies.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { extractForwardedClientIp, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { clearAuthCookies } from '@/lib/auth/session';
import { BACKEND_API_URL } from '@/lib/env.server';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { code: 'CSRF_FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 }
    );
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;

  if (accessToken) {
    try {
      const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
      const clientIp = extractForwardedClientIp(request.headers);
      if (clientIp) {
        headers['X-Forwarded-For'] = clientIp;
      }
      await fetch(`${BACKEND_API_URL}/auth/logout`, {
        method: 'POST',
        headers,
        cache: 'no-store',
      });
    } catch {
      // Clear local cookies even if backend is unreachable
    }
  }

  await clearAuthCookies();
  return NextResponse.json({ success: true, message: 'Session cleared' });
}
