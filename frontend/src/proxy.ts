/**
 * @file proxy.ts
 * @description Layer 1 (Optimistic Edge Check) of the Defense-in-Depth Security Model.
 */

import { jwtVerify } from 'jose';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_PREFIXES: string[] = ['/account', '/history', '/settings'];
const REGISTERED_ONLY_PREFIXES: string[] = ['/settings/integrations'];
const AUTH_PREFIXES = ['/login', '/register'];

interface VerifiedEdgeSession {
  userId: string;
  isAnonymous: boolean;
}

function getSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) return new Uint8Array();
  return new TextEncoder().encode(secret);
}

async function verifyAccessToken(token: string | undefined): Promise<VerifiedEdgeSession | null> {
  if (!token) return null;
  const secretBytes = getSecretBytes();
  if (secretBytes.length === 0) return null;
  try {
    const { payload } = await jwtVerify(token, secretBytes, {
      algorithms: ['HS256'],
      issuer: 'ezcv-api',
      audience: 'ezcv-web',
    });
    if (!payload.sub) return null;
    const isAnon = Boolean(payload.anon) || payload.role === 'guest';
    return {
      userId: payload.sub,
      isAnonymous: isAnon,
    };
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get('access_token')?.value;
  const session = await verifyAccessToken(accessToken);

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isRegisteredOnly = REGISTERED_ONLY_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isAuthRoute = AUTH_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isRegisteredOnly && (!session || session.isAnonymous)) {
    const regUrl = new URL('/register', request.url);
    regUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(regUrl);
  }

  if (isAuthRoute && session && !session.isAnonymous) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|fonts|favicon.ico|forme_bg\\.wasm|pdf\\.worker\\.min\\.mjs|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff2?)$).*)',
  ],
};
