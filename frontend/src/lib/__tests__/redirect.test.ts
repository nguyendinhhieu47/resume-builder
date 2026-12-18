import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeInternalRedirect } from '../redirect.ts';

test('sanitizeInternalRedirect keeps internal app paths with query strings', () => {
  assert.equal(sanitizeInternalRedirect('/cv-builder?id=1'), '/cv-builder?id=1');
  assert.equal(sanitizeInternalRedirect('/settings/integrations'), '/settings/integrations');
});

test('sanitizeInternalRedirect falls back for empty or non-relative targets', () => {
  assert.equal(sanitizeInternalRedirect(undefined), '/dashboard');
  assert.equal(sanitizeInternalRedirect(''), '/dashboard');
  assert.equal(sanitizeInternalRedirect('https://evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('//evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('/\\evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('javascript:alert(1)', '/home'), '/home');
});

test('sanitizeInternalRedirect rejects control characters that browsers strip', () => {
  assert.equal(sanitizeInternalRedirect('/\t/evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('/\n//evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('/\r/evil.com'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('/dashboard\u0000'), '/dashboard');
  assert.equal(sanitizeInternalRedirect('/x\u007F'), '/dashboard');
});
