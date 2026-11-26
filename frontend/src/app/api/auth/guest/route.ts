import { NextResponse } from 'next/server';

import { AuthResponseSchema } from '@/contracts/auth.contract';
import { setAuthCookies } from '@/lib/auth/session';
import { BACKEND_API_URL } from '@/lib/env.server';

export async function POST() {
  try {
    const upstream = await fetch(`${BACKEND_API_URL}/auth/guest`, {
      method: 'POST',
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
    await setAuthCookies(authData.accessToken, authData.refreshToken, {
      id: authData.user.id,
      username: authData.user.username,
      name: authData.user.name,
      email: authData.user.email ?? '',
      isAnonymous: authData.user.isAnonymous,
    });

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
