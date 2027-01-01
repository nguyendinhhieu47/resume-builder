/**
 * @file proxy.ts
 * @description Layer 1 (Optimistic Edge Check) of the Defense-in-Depth Security Model.
 */

import { jwtVerify } from 'jose';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { getJwtSecretBytes } from '@/lib/auth/jwt-secret';
import { isProtectedPath } from '@/lib/auth/protected-paths';
import { pathWhenSignedIn } from '@/lib/redirect';
import { buildCsp, securityHeaders } from '@/lib/security/csp';
import { isServedOverHttps } from '@/lib/security/https';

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

function generateNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

function applySecurityHeaders(response: NextResponse, csp: string): NextResponse {
  const headers = securityHeaders({ csp, hsts: isServedOverHttps() });
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

async function guard(request: NextRequest, next: () => NextResponse): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get('access_token')?.value;
  const session = await verifyAccessToken(accessToken);

  const isProtected = isProtectedPath(pathname);
  const isAuthRoute = AUTH_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && session && !session.isAnonymous) {
    const { searchParams } = request.nextUrl;
    const target = pathWhenSignedIn(searchParams.get('redirectTo'), request.cookies.get('ezcv_user')?.value);
    return NextResponse.redirect(new URL(target, request.url));
  }

  return next();
}

export async function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV !== 'production',
    // The Go API is same-origin at /api/v1, so connect-src 'self' covers it.
    connectOrigins: [],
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
  // By folder and file, not by ending: a page's address may end in .png too.
  matcher: [
    '/((?!_next/static/|_next/image|fonts/|templates/previews/|samples/avatars/|(?:favicon\\.ico|icon\\.svg|apple-icon\\.png|globe\\.svg|forme_bg\\.wasm|pdf\\.worker\\.min\\.mjs)$).*)',
  ],
};
