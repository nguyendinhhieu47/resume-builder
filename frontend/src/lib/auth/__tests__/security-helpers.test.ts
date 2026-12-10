import assert from 'node:assert/strict';
import test from 'node:test';

import {
  extractForwardedClientIp,
  isSameOriginRequest,
  validateProxyPath,
} from '../security-helpers.ts';

test('isSameOriginRequest allows safe methods and matching origins', () => {
  const getReq = new Request('http://localhost:3000/api/proxy/documents', {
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
  const crossSite = new Request('http://localhost:3000/api/proxy/documents', {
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

test('validateProxyPath allows document routes and read-only auth profile routes only', () => {
  assert.equal(validateProxyPath(['documents', '123'], 'PATCH'), '/documents/123');
  assert.equal(validateProxyPath(['auth', 'me'], 'GET'), '/auth/me');
  assert.equal(validateProxyPath(['auth', 'guest', 'summary'], 'GET'), '/auth/guest/summary');

  assert.equal(validateProxyPath(['auth', 'login'], 'POST'), null);
  assert.equal(validateProxyPath(['auth', 'register'], 'POST'), null);
  assert.equal(validateProxyPath(['auth', 'refresh'], 'POST'), null);
  assert.equal(validateProxyPath(['auth', 'guest'], 'POST'), null);
  assert.equal(validateProxyPath(['auth', 'me'], 'POST'), null);
  assert.equal(validateProxyPath(['documents', '..'], 'GET'), null);
});

test('extractForwardedClientIp sanitizes headers', () => {
  const valid = new Headers({ 'x-forwarded-for': '203.0.113.10, 172.18.0.2' });
  assert.equal(extractForwardedClientIp(valid), '203.0.113.10, 172.18.0.2');

  const dirty = new Headers({ 'x-forwarded-for': '203.0.113.10; inject=bad' });
  assert.equal(extractForwardedClientIp(dirty), null);
});
