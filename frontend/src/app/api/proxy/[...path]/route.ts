/**
 * @file route.ts
 * @description Hardened BFF Reverse Proxy Catch-all Route Handler (/api/proxy/[...path]).
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_API_URL } from '@/lib/env.server';

const ALLOWED_TOP_SEGMENTS = new Set([
  'health',
  'ai',
  'public',
  'auth',
  'cv',
  'documents',
  'applications',
  'agent',
  'events',
  'me',
]);

function validateProxySegments(segments: string[]): string | null {
  if (segments.length === 0 || !ALLOWED_TOP_SEGMENTS.has(segments[0])) {
    return null;
  }
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('\\') || seg.includes('\0')) {
      return null;
    }
  }
  return '/' + segments.map((s) => encodeURIComponent(s)).join('/');
}

async function proxyHandler(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const safePath = validateProxySegments(path);
  if (!safePath) {
    return NextResponse.json(
      { code: 'FORBIDDEN_PROXY_PATH', message: 'Disallowed upstream API path' },
      { status: 403 }
    );
  }

  const targetUrl = `${BACKEND_API_URL}${safePath}${request.nextUrl.search}`;

  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;

  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  const accept = request.headers.get('accept');
  if (accept) headers.set('Accept', accept);
  const sharePassword = request.headers.get('x-share-password');
  if (sharePassword) headers.set('X-Share-Password', sharePassword);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const isBodyAllowed = !['GET', 'HEAD'].includes(request.method);
    const body = isBodyAllowed ? await request.arrayBuffer() : undefined;

    const backendResponse = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
    });

    if (path[0] === 'events' && backendResponse.ok && backendResponse.body) {
      return new NextResponse(backendResponse.body, {
        status: backendResponse.status,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    const responseData = await backendResponse.arrayBuffer();
    const responseHeaders = new Headers();

    const respType = backendResponse.headers.get('content-type');
    if (respType) responseHeaders.set('Content-Type', respType);
    const respDisp = backendResponse.headers.get('content-disposition');
    if (respDisp) responseHeaders.set('Content-Disposition', respDisp);
    responseHeaders.set('Cache-Control', 'no-store');

    return new NextResponse(responseData, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('[BFF Proxy Error]:', error);
    return NextResponse.json(
      { code: 'GATEWAY_ERROR', message: 'Unable to reach backend upstream' },
      { status: 502 }
    );
  }
}

export const GET = proxyHandler;
export const POST = proxyHandler;
export const PUT = proxyHandler;
export const PATCH = proxyHandler;
export const DELETE = proxyHandler;
