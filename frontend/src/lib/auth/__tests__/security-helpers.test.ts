import assert from 'node:assert/strict';
import test from 'node:test';

import { backendClientIpHeaders, isSameOriginRequest } from '../security-helpers.ts';

test('isSameOriginRequest allows safe methods and matching origins', () => {
  const getReq = new Request('http://localhost:3000/api/v1/documents', {
    method: 'GET',
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(isSameOriginRequest(getReq), true);

  const sameOriginPost = new Request('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'sec-fetch-site': 'same-origin',
    },
  });
  assert.equal(isSameOriginRequest(sameOriginPost), true);
});

test('isSameOriginRequest rejects cross-site, null origin, and mismatched origin', () => {
  const crossSite = new Request('http://localhost:3000/api/v1/documents', {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: 'https://attacker.example',
      'sec-fetch-site': 'cross-site',
    },
  });
  assert.equal(isSameOriginRequest(crossSite), false);

  const nullOrigin = new Request('http://localhost:3000/api/auth/logout', {
    method: 'POST',
    headers: { host: 'localhost:3000', origin: 'null' },
  });
  assert.equal(isSameOriginRequest(nullOrigin), false);

  const mismatchReferer = new Request('http://localhost:3000/api/auth/refresh', {
    method: 'POST',
    headers: { host: 'localhost:3000', referer: 'https://evil.example/form' },
  });
  assert.equal(isSameOriginRequest(mismatchReferer), false);
});

test('backendClientIpHeaders forwards x-real-ip as X-Real-IP only when proxy headers are trusted', () => {
  const headers = new Headers({ 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '198.51.100.7' });
  assert.deepEqual(backendClientIpHeaders(headers, { TRUST_PROXY_HEADERS: 'true' }), {
    'X-Real-IP': '203.0.113.10',
  });
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-real-ip': '2001:db8::1' }), { TRUST_PROXY_HEADERS: 'true' }),
    { 'X-Real-IP': '2001:db8::1' }
  );
});

test('backendClientIpHeaders sends nothing when untrusted, missing, or malformed', () => {
  const headers = new Headers({ 'x-real-ip': '203.0.113.10' });
  assert.deepEqual(backendClientIpHeaders(headers, {}), {});
  assert.deepEqual(backendClientIpHeaders(headers, { TRUST_PROXY_HEADERS: 'false' }), {});
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-forwarded-for': '203.0.113.10' }), { TRUST_PROXY_HEADERS: 'true' }),
    {}
  );
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-real-ip': '203.0.113.10, 10.0.0.1' }), { TRUST_PROXY_HEADERS: 'true' }),
    {}
  );
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-real-ip': '1.2.3.4; inject=bad' }), { TRUST_PROXY_HEADERS: 'true' }),
    {}
  );
});

// Shared vectors with backend/internal/platform/ratelimit/forwarded_test.go:
// hex(HMAC-SHA256(JWT_SECRET, "ezcv-client-ip:v1:" + ip)).
const FORWARD_KEY = 'test-jwt-secret-0123456789abcdef';

test('backendClientIpHeaders also sends a signed X-EzCV-Client-IP when JWT_SECRET is set', () => {
  const env = { TRUST_PROXY_HEADERS: 'true', JWT_SECRET: FORWARD_KEY };
  assert.deepEqual(backendClientIpHeaders(new Headers({ 'x-real-ip': '203.0.113.10' }), env), {
    'X-Real-IP': '203.0.113.10',
    'X-EzCV-Client-IP': '203.0.113.10',
    'X-EzCV-Client-IP-Sig': 'd1db2f747b3309e8f8716672682bb0abccf91ab3ead550373a12c5dab90da852',
  });
  assert.deepEqual(backendClientIpHeaders(new Headers({ 'x-real-ip': '2001:db8::1' }), env), {
    'X-Real-IP': '2001:db8::1',
    'X-EzCV-Client-IP': '2001:db8::1',
    'X-EzCV-Client-IP-Sig': '7dc0a7b01f9c43d5aae80ffc09277523a46561268021f844b9359882abdb5430',
  });
});

test('backendClientIpHeaders never signs when proxy headers are untrusted or the IP is malformed', () => {
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-real-ip': '203.0.113.10' }), { JWT_SECRET: FORWARD_KEY }),
    {}
  );
  assert.deepEqual(
    backendClientIpHeaders(new Headers({ 'x-real-ip': '203.0.113.10, 10.0.0.1' }), {
      TRUST_PROXY_HEADERS: 'true',
      JWT_SECRET: FORWARD_KEY,
    }),
    {}
  );
});
