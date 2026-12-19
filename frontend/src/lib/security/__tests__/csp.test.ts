import assert from 'node:assert/strict';
import test from 'node:test';

import { getJwtSecretBytes } from '../../auth/jwt-secret.ts';
import { buildCsp, securityHeaders } from '../csp.ts';

test('prod CSP carries the nonce and no unsafe-inline/unsafe-eval in script-src', () => {
  const csp = buildCsp({ nonce: 'abc', isDev: false, connectOrigins: [] });
  assert.ok(csp.includes("'nonce-abc'"));
  assert.ok(csp.includes("'strict-dynamic'"));
  assert.ok(csp.includes("'wasm-unsafe-eval'"));
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
  assert.doesNotMatch(csp, /'unsafe-eval'/);
});

test('dev CSP allows unsafe-eval and local backend origins', () => {
  const csp = buildCsp({ nonce: 'abc', isDev: true, connectOrigins: [] });
  assert.ok(csp.includes("'unsafe-eval'"));
  assert.ok(csp.includes('http://localhost:8080 ws://localhost:3000'));
});

test('connect-src includes blob/data and the configured origins', () => {
  const csp = buildCsp({ nonce: 'n', isDev: false, connectOrigins: ['https://api.example.com'] });
  assert.match(csp, /connect-src 'self' blob: data: https:\/\/api\.example\.com/);
  assert.ok(csp.includes("worker-src 'self' blob:"));
});

test('HSTS only when hsts is true', () => {
  const csp = buildCsp({ nonce: 'n', isDev: false, connectOrigins: [] });
  assert.equal(securityHeaders({ csp, hsts: false })['Strict-Transport-Security'], undefined);
  assert.match(securityHeaders({ csp, hsts: true })['Strict-Transport-Security'], /max-age=31536000/);
  assert.equal(securityHeaders({ csp, hsts: false })['Content-Security-Policy'], csp);
  assert.equal(securityHeaders({ csp, hsts: false })['X-Frame-Options'], 'DENY');
});

test('getJwtSecretBytes ignores JWT_SECRET_KEY', () => {
  const prevA = process.env.JWT_SECRET;
  const prevB = process.env.JWT_SECRET_KEY;
  try {
    delete process.env.JWT_SECRET;
    process.env.JWT_SECRET_KEY = 'legacy-secret-value-123456';
    assert.equal(getJwtSecretBytes().length, 0);
    process.env.JWT_SECRET = 'new-secret';
    assert.equal(getJwtSecretBytes().length, 10);
  } finally {
    if (prevA === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevA;
    if (prevB === undefined) delete process.env.JWT_SECRET_KEY; else process.env.JWT_SECRET_KEY = prevB;
  }
});
