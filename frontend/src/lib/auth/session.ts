/**
 * @file session.ts
 * @description HTTP-Only cookie management for authentication tokens.
 */

import 'server-only';
import { cookies } from 'next/headers';

const IS_PROD = process.env.NODE_ENV === 'production';

const ACCESS_TOKEN_MAX_AGE = 60 * 60 * 24;          // 24 hours (aligned with Golang JWT)
const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30;    // 30 days for registered accounts
const GUEST_REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 90; // 90 days sliding for guest sessions

const REFRESH_TOKEN_PATH = '/api/auth/refresh';

export interface SessionUserSummary {
  id: string;
  username?: string;
  name: string;
  email?: string | null;
  isAnonymous?: boolean;
}

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string,
  user?: SessionUserSummary
): Promise<void> {
  const cookieStore = await cookies();
  const refreshMaxAge = user?.isAnonymous ? GUEST_REFRESH_TOKEN_MAX_AGE : REFRESH_TOKEN_MAX_AGE;

  cookieStore.set('access_token', accessToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });

  cookieStore.set('refresh_token', refreshToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'strict',
    path: REFRESH_TOKEN_PATH,
    maxAge: refreshMaxAge,
  });

  if (user) {
    cookieStore.set(
      'ezcv_user',
      JSON.stringify({
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email ?? '',
        isAnonymous: Boolean(user.isAnonymous),
      }),
      {
        httpOnly: false,
        secure: IS_PROD,
        sameSite: 'lax',
        path: '/',
        maxAge: user.isAnonymous ? GUEST_REFRESH_TOKEN_MAX_AGE : ACCESS_TOKEN_MAX_AGE,
      }
    );
  }
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.delete('access_token');
  cookieStore.delete('ezcv_user');
  cookieStore.delete({
    name: 'refresh_token',
    path: REFRESH_TOKEN_PATH,
  });
}
