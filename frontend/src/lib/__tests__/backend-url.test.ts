import assert from 'node:assert/strict';
import test from 'node:test';

import { backendApiUrl } from '../backend-url.ts';

function withBackendOrigin(value: string | undefined, fn: () => void) {
  const prev = process.env.BACKEND_ORIGIN;
  try {
    if (value === undefined) delete process.env.BACKEND_ORIGIN;
    else process.env.BACKEND_ORIGIN = value;
    fn();
  } finally {
    if (prev === undefined) delete process.env.BACKEND_ORIGIN;
    else process.env.BACKEND_ORIGIN = prev;
  }
}

test('backendApiUrl resolves /api/v1 against BACKEND_ORIGIN', () => {
  withBackendOrigin('https://x.internal', () => {
    assert.equal(backendApiUrl(), 'https://x.internal/api/v1');
  });
  withBackendOrigin('http://backend:8080/', () => {
    assert.equal(backendApiUrl(), 'http://backend:8080/api/v1');
  });
});

test('backendApiUrl falls back to the local Go API when BACKEND_ORIGIN is unset or invalid', () => {
  withBackendOrigin(undefined, () => {
    assert.equal(backendApiUrl(), 'http://localhost:8080/api/v1');
  });
  withBackendOrigin('not a url', () => {
    assert.equal(backendApiUrl(), 'http://localhost:8080/api/v1');
  });
});

test('backendApiUrl warns once when production falls back to the local Go API', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const prevEnv = process.env.NODE_ENV;
  const env = process.env as Record<string, string | undefined>;
  try {
    env.NODE_ENV = 'production';
    withBackendOrigin(undefined, () => {
      assert.equal(backendApiUrl(), 'http://localhost:8080/api/v1');
      assert.equal(backendApiUrl(), 'http://localhost:8080/api/v1');
    });
    withBackendOrigin('https://x.internal', () => {
      assert.equal(backendApiUrl(), 'https://x.internal/api/v1');
    });
  } finally {
    if (prevEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = prevEnv;
  }
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0]?.arguments[0]), /BACKEND_ORIGIN is not set/);
});
