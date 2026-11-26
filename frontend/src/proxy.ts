/**
 * @file proxy.ts
 * @description Layer 1 (Optimistic Edge Check) of the Defense-in-Depth Security Model.
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_PREFIXES: string[] = ['/account', '/history', '/settings'];
const REGISTERED_ONLY_PREFIXES: string[] = ['/settings/integrations'];
const AUTH_PREFIXES = ['/login', '/register'];

function isGuestCookie(request: NextRequest): boolean {
  const raw = request.cookies.get('ezcv_user')?.value;
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { isAnonymous?: boolean };
    return Boolean(parsed?.isAnonymous);
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get('access_token')?.value;
  const isGuest = isGuestCookie(request);

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isRegisteredOnly = REGISTERED_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isAuthRoute = AUTH_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !accessToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isRegisteredOnly && isGuest) {
    const regUrl = new URL('/register', request.url);
    regUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(regUrl);
  }

  if (isAuthRoute && accessToken && !isGuest) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|fonts|favicon.ico|forme_bg\\.wasm|pdf\\.worker\\.min\\.mjs|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff2?)$).*)',
  ],
};
