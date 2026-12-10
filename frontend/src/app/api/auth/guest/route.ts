import { NextResponse } from 'next/server';

import { AuthResponseSchema } from '@/contracts/auth.contract';
import { extractForwardedClientIp, isSameOriginRequest } from '@/lib/auth/security-helpers';
import { setAuthCookies } from '@/lib/auth/session';
import { BACKEND_API_URL } from '@/lib/env.server';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { code: 'CSRF_FORBIDDEN', message: 'Cross-origin request rejected' },
      { status: 403 }
    );
  }
  try {
    let rememberMe = true;
    try {
      const body = (await request.json()) as { rememberMe?: boolean } | null;
      if (body && typeof body.rememberMe === 'boolean') {
        rememberMe = body.rememberMe;
      }
    } catch {
      // Optional JSON body
    }

    const headers: Record<string, string> = {};
    const clientIp = extractForwardedClientIp(request.headers);
    if (clientIp) {
      headers['X-Forwarded-For'] = clientIp;
    }

    const upstream = await fetch(`${BACKEND_API_URL}/auth/guest`, {
      method: 'POST',
      headers,
      cache: 'no-store',
    });

    const json = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return NextResponse.json(
        {
          code: (json as { code?: string }).code || 'GUEST_BOOTSTRAP_FAILED',
          message: (json as { message?: string }).message || 'Could not initialize guest session',
        },
        { status: upstream.status }
      );
    }

    const authData = AuthResponseSchema.parse(json);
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

    return NextResponse.json(
      { success: true, user: authData.user },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { code: 'GUEST_UNAVAILABLE', message: 'Guest session service is unavailable' },
      { status: 503 }
    );
  }
}
