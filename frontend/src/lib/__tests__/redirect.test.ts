import assert from 'node:assert/strict';
import test from 'node:test';

import { pricingPath, registerPath, sanitizeInternalRedirect, verifyEmailPath } from '../redirect.ts';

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

test('verifyEmailPath carries where to go next, and that the email did not go out', () => {
  assert.equal(verifyEmailPath('/cv-builder?id=1&tab=a'), '/verify-email?redirectTo=%2Fcv-builder%3Fid%3D1%26tab%3Da');
  assert.equal(verifyEmailPath('/dashboard', { isSent: false }), '/verify-email?redirectTo=%2Fdashboard&sent=0');
});

test('pricingPath and registerPath only lead back into this app', () => {
  assert.equal(pricingPath('/cv-builder?id=1&tab=ai'), '/pricing?from=%2Fcv-builder%3Fid%3D1%26tab%3Dai');
  assert.equal(pricingPath('https://evil.com/'), '/pricing?from=%2Fdashboard');
  assert.equal(registerPath('/cv-builder?id=1'), '/register?redirectTo=%2Fcv-builder%3Fid%3D1');
  assert.equal(registerPath('//evil.com'), '/register?redirectTo=%2Fdashboard');
});
