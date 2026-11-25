/**
 * @file session.ts
 * @description HTTP-Only cookie management for authentication tokens.
 *
 * This module handles the secure storage and removal of authentication tokens
 * using HTTP-Only cookies. It is the ONLY place where auth tokens are written
 * to cookies in the entire application.
 *
 * Security Measures:
 * - `httpOnly: true` → Prevents XSS attacks from accessing tokens via `document.cookie`
 * - `secure: true` (production) → Ensures cookies are only transmitted over HTTPS
 * - `sameSite: 'lax'` (access) → Protects against CSRF while allowing navigation
 * - `sameSite: 'strict'` (refresh) → Maximum CSRF protection for refresh endpoint
 * - `path: '/api/auth/refresh'` (refresh) → Browser only sends refresh token to the refresh endpoint
 *
 * IMPORTANT: This file is protected by the `server-only` package.
 * Importing it into a `'use client'` component will cause a build-time error,
 * preventing accidental exposure of server-side secrets to the browser.
 *
 * @see src/lib/auth/dal.ts for session verification (Data Access Layer)
 * @see src/app/api/auth/ for authentication Route Handlers
 */

import 'server-only';
import { cookies } from 'next/headers';

/** Whether the application is running in production mode. */
const IS_PROD = process.env.NODE_ENV === 'production';

/**
 * Cookie expiration durations.
 * - Access token: 15 minutes (short-lived for security)
 * - Refresh token: 7 days (long-lived for user convenience)
 */
const ACCESS_TOKEN_MAX_AGE = 60 * 60 * 24;      // 24 hours (aligned with Golang JWT)
const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** The restricted path where the refresh token cookie is valid. */
const REFRESH_TOKEN_PATH = '/api/auth/refresh';

export interface SessionUserSummary {
  id: string;
  username?: string;
  name: string;
  email: string;
}

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string,
  user?: SessionUserSummary
): Promise<void> {
  const cookieStore = await cookies();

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
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });

  if (user) {
    cookieStore.set('ezcv_user', JSON.stringify(user), {
      httpOnly: false,
      secure: IS_PROD,
      sameSite: 'lax',
      path: '/',
      maxAge: ACCESS_TOKEN_MAX_AGE,
    });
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
