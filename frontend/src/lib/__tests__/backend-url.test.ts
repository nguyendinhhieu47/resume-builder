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
