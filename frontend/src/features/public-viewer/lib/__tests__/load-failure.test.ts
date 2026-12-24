import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import { gateErrorKey, loadFailureKind, localCopyFor, lockedTitle, retryMessageKey } from '../load-failure.ts';

const apiError = (status: number, code: string, details?: unknown) =>
  new ApiError(status, code, code, details);

test('a 404 from the API is not-found', () => {
  assert.equal(loadFailureKind(apiError(404, 'NOT_FOUND')), 'not-found');
});

test('the 403 the password gate uses today is password', () => {
  assert.equal(loadFailureKind(apiError(403, 'PASSWORD_REQUIRED')), 'password');
});

test('everything else is network, never "not found"', () => {
  for (const err of [
    apiError(429, 'RATE_LIMITED'),
    apiError(500, 'INTERNAL_ERROR'),
    apiError(503, 'UNKNOWN_ERROR'),
    new TypeError('Failed to fetch'),
    new DOMException('timed out', 'TimeoutError'),
    new SyntaxError('Unexpected token <'),
    undefined,
  ]) {
    assert.equal(loadFailureKind(err), 'network');
  }
});

test('only a real connection failure says to check the connection', () => {
  assert.equal(retryMessageKey(new TypeError('Failed to fetch')), 'networkDesc');
  assert.equal(retryMessageKey(new DOMException('timed out', 'TimeoutError')), 'networkDesc');
  for (const err of [apiError(429, 'RATE_LIMITED'), apiError(500, 'X'), apiError(503, 'X'), new SyntaxError('bad JSON')]) {
    assert.equal(retryMessageKey(err), 'busyDesc');
  }
});

test('the gate says why an attempt failed', () => {
  assert.equal(gateErrorKey(apiError(403, 'PASSWORD_REQUIRED')), 'incorrectPassword');
  assert.equal(gateErrorKey(apiError(429, 'RATE_LIMITED')), 'tooManyAttempts');
  assert.equal(gateErrorKey(apiError(502, 'X')), 'busyDesc');
  assert.equal(gateErrorKey(new TypeError('Failed to fetch')), 'networkDesc');
});

test('the gate takes the title from the error body, else the slug', () => {
  assert.equal(lockedTitle(apiError(403, 'X', { title: 'Backend CV' }), 'backend-cv'), 'Backend CV');
  assert.equal(lockedTitle(apiError(403, 'X'), 'backend-cv'), 'backend-cv');
  assert.equal(lockedTitle(apiError(403, 'X', { title: '' }), 'backend-cv'), 'backend-cv');
});

test('a local copy needs the same owner and slug, public, not trashed, no password', () => {
  const doc = { slug: 'a', ownerUsername: 'lan', isPublic: true, hasSharePassword: false, deletedAt: null };
  const find = (d: Parameters<typeof localCopyFor>[0][number], me?: string) =>
    localCopyFor([d], 'a', 'lan', me);
  assert.equal(find(doc), doc);
  assert.equal(localCopyFor([doc], 'b', 'lan'), undefined);
  assert.equal(localCopyFor([doc], 'a', 'minh'), undefined);
  assert.equal(find({ ...doc, isPublic: false }), undefined);
  assert.equal(find({ ...doc, deletedAt: '2026-01-01' }), undefined);
  // The password cannot be checked on this device, so the copy stays closed.
  assert.equal(find({ ...doc, hasSharePassword: true }), undefined);
});

test('a copy the API stored without an owner belongs to the signed-in user', () => {
  const doc = { slug: 'a', isPublic: true, hasSharePassword: false };
  assert.ok(localCopyFor([doc], 'a', 'lan', 'lan'));
  assert.equal(localCopyFor([doc], 'a', 'lan', 'minh'), undefined);
  assert.equal(localCopyFor([doc], 'a', 'lan'), undefined);
});
