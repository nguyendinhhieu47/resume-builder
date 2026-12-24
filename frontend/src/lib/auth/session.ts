/**
 * @file session.ts
 * @description HTTP-Only cookie management for authentication tokens.
 */

import 'server-only';
import { cookies } from 'next/headers';

// COOKIE_SECURE=false lets the local Docker stack run over plain http; staging/production keep Secure cookies.
const IS_PROD =
  process.env.COOKIE_SECURE !== undefined && process.env.COOKIE_SECURE !== ''
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production';

const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30;    // 30 days for registered accounts
const GUEST_REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 90; // 90 days sliding for guest sessions

const REFRESH_TOKEN_PATH = '/api/auth/refresh';
const REMEMBER_COOKIE_NAME = 'ezcv_remember';

export interface SessionUserSummary {
  id: string;
  username?: string;
  name: string;
  email?: string | null;
  isAnonymous?: boolean;
}

/** Who the browser says it is signed in as. For display and clean-up only, never for permission. */
export async function readSessionUser(): Promise<SessionUserSummary | null> {
  const raw = (await cookies()).get('ezcv_user')?.value;
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as Partial<SessionUserSummary> | null;
    return typeof user?.id === 'string' ? (user as SessionUserSummary) : null;
  } catch {
    return null;
  }
}

/** Whether the registered person asked to stay signed in ("Remember me"). */
export async function isSessionRemembered(): Promise<boolean> {
  return (await cookies()).get(REMEMBER_COOKIE_NAME)?.value === '1';
}

/** Shows a registered person's new name, username or email at once; the session stays as it is. */
export async function updateSessionUser(user: SessionUserSummary): Promise<void> {
  if ((await readSessionUser())?.id !== user.id) return;
  await setUserCookie(user, await isSessionRemembered(), REFRESH_TOKEN_MAX_AGE);
}

async function setUserCookie(user: SessionUserSummary, persist: boolean, maxAge: number): Promise<void> {
  (await cookies()).set(
    'ezcv_user',
    JSON.stringify({
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email ?? '',
      isAnonymous: Boolean(user.isAnonymous),
      rememberMe: persist,
    }),
    {
      httpOnly: false,
      secure: IS_PROD,
      sameSite: 'lax',
      path: '/',
      ...(persist ? { maxAge } : {}),
    }
  );
}

export interface SetAuthCookieOptions {
  rememberMe?: boolean;
}

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string,
  user?: SessionUserSummary,
  options?: SetAuthCookieOptions
): Promise<void> {
  const cookieStore = await cookies();
  const isAnon = Boolean(user?.isAnonymous);
  // Registered users default to session cookies unless they explicitly check "Remember me".
  // Guest sessions persist by default unless Shared-PC mode sets rememberMe=false.
  const persist = isAnon ? (options?.rememberMe ?? true) : Boolean(options?.rememberMe);
  const refreshMaxAge = isAnon ? GUEST_REFRESH_TOKEN_MAX_AGE : REFRESH_TOKEN_MAX_AGE;

  cookieStore.set('access_token', accessToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    path: '/',
    ...(persist ? { maxAge: refreshMaxAge } : {}),
  });

  cookieStore.set('refresh_token', refreshToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'strict',
    path: REFRESH_TOKEN_PATH,
    ...(persist ? { maxAge: refreshMaxAge } : {}),
  });

  if (user) await setUserCookie(user, persist, refreshMaxAge);

  if (isAnon) {
    if (!persist) {
      cookieStore.set(REMEMBER_COOKIE_NAME, '0', {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: 'lax',
        path: '/',
      });
    } else {
      cookieStore.delete(REMEMBER_COOKIE_NAME);
    }
  } else if (persist) {
    cookieStore.set(REMEMBER_COOKIE_NAME, '1', {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_TOKEN_MAX_AGE,
    });
  } else {
    cookieStore.delete(REMEMBER_COOKIE_NAME);
  }
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.delete('access_token');
  cookieStore.delete('ezcv_user');
  cookieStore.delete(REMEMBER_COOKIE_NAME);
  cookieStore.delete({
    name: 'refresh_token',
    path: REFRESH_TOKEN_PATH,
  });
}
