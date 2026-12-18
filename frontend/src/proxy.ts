/**
 * @file proxy.ts
 * @description Layer 1 (Optimistic Edge Check) of the Defense-in-Depth Security Model.
 */

import { jwtVerify } from 'jose';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { getJwtSecretBytes } from '@/lib/auth/jwt-secret';
import { buildCsp, securityHeaders } from '@/lib/security/csp';

const PROTECTED_PREFIXES: string[] = ['/account', '/history', '/settings'];
const REGISTERED_ONLY_PREFIXES: string[] = ['/settings/integrations'];
const AUTH_PREFIXES = ['/login', '/register'];

interface VerifiedEdgeSession {
  userId: string;
  isAnonymous: boolean;
}

async function verifyAccessToken(token: string | undefined): Promise<VerifiedEdgeSession | null> {
  if (!token) return null;
  const secretBytes = getJwtSecretBytes();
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

function resolveConnectOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) return [];
  try {
    return [new URL(raw).origin];
  } catch {
    return [];
  }
}

function generateNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

function applySecurityHeaders(response: NextResponse, csp: string): NextResponse {
  const headers = securityHeaders({ csp, hsts: process.env.COOKIE_SECURE === 'true' });
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

async function guard(request: NextRequest, next: () => NextResponse): Promise<NextResponse> {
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

  return next();
}

export async function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV !== 'production',
    connectOrigins: resolveConnectOrigins(),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = await guard(request, () =>
    NextResponse.next({ request: { headers: requestHeaders } })
  );
  return applySecurityHeaders(response, csp);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|fonts|favicon.ico|forme_bg\\.wasm|pdf\\.worker\\.min\\.mjs|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ttf|woff2?)$).*)',
  ],
};
