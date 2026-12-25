import assert from 'node:assert/strict';
import test from 'node:test';

import {
  forgotPasswordPath,
  loginPath,
  pathWhenSignedIn,
  pricingPath,
  registerPath,
  sanitizeInternalRedirect,
  verifyEmailPath,
} from '../redirect.ts';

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

test('sanitizeInternalRedirect rejects paths that resolve to another host', () => {
  for (const path of ['/.//evil.com', '/a/..//evil.com', '/%2e//evil.com', '/./\\evil.com']) {
    assert.equal(sanitizeInternalRedirect(path), '/dashboard', path);
  }
  assert.equal(sanitizeInternalRedirect('/pricing?from=//evil.com'), '/pricing?from=//evil.com', 'only a value');
});

const target = '/pricing?pack=50&from=%2Fcv-builder%3Fid%3D1%26tab%3Dai';
const carried = (path: string) => new URL(path, 'http://ezcv.test').searchParams.get('redirectTo');

test('what a person was about to do survives signing up, signing in and a forgotten password', () => {
  for (const path of [registerPath(target), loginPath(target), forgotPasswordPath(target), loginPath(target, { isReset: true })]) {
    assert.equal(sanitizeInternalRedirect(carried(path) ?? ''), target, path);
  }
  assert.equal(loginPath('/dashboard', { isReset: true }), '/login?redirectTo=%2Fdashboard&reset=1');
  for (const make of [registerPath, loginPath, forgotPasswordPath]) {
    for (const evil of ['https://evil.com', '//evil.com', '/\\evil.com', '/.//evil.com', 'javascript:alert(1)']) {
      assert.equal(carried(make(evil)), '/dashboard', evil);
    }
  }
});

test('a signed-in person on a sign-in page goes on to where the page would have led', () => {
  const ann = JSON.stringify({ id: 'u-1', isAnonymous: false });
  assert.equal(pathWhenSignedIn(target, ann), target);
  assert.equal(pathWhenSignedIn(null, ann), '/dashboard');
  for (const evil of ['https://evil.com', '//evil.com', '/\t/evil.com', '/.//evil.com']) {
    assert.equal(pathWhenSignedIn(evil, ann), '/dashboard', evil);
  }
});

test('a page that would send the person back to signing in is not gone to: that would never end', () => {
  for (const cookie of [undefined, '', 'broken', 'null', '{}', JSON.stringify({ id: 'g-1', isAnonymous: true })]) {
    assert.equal(pathWhenSignedIn(target, cookie), '/dashboard', cookie);
  }
});
