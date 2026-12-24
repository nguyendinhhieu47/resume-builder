import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import { gateErrorKey, loadFailureKind, localCopyFor, lockedTitle } from '../load-failure.ts';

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

test('the gate says why an attempt failed', () => {
  assert.equal(gateErrorKey(apiError(403, 'PASSWORD_REQUIRED')), 'incorrectPassword');
  assert.equal(gateErrorKey(apiError(429, 'RATE_LIMITED')), 'tooManyAttempts');
  assert.equal(gateErrorKey(new TypeError('Failed to fetch')), 'networkDesc');
  assert.equal(gateErrorKey(apiError(404, 'NOT_FOUND')), 'notFoundError');
});

test('the gate takes the title from the error body, else the slug', () => {
  assert.equal(lockedTitle(apiError(403, 'X', { title: 'Backend CV' }), 'backend-cv'), 'Backend CV');
  assert.equal(lockedTitle(apiError(403, 'X'), 'backend-cv'), 'backend-cv');
  assert.equal(lockedTitle(apiError(403, 'X', { title: '' }), 'backend-cv'), 'backend-cv');
});

test('a local copy is shown only when public, not trashed and without a password', () => {
  const doc = { slug: 'a', isPublic: true, hasSharePassword: false, deletedAt: null };
  assert.equal(localCopyFor([doc], 'a'), doc);
  assert.equal(localCopyFor([doc], 'b'), undefined);
  assert.equal(localCopyFor([{ ...doc, isPublic: false }], 'a'), undefined);
  assert.equal(localCopyFor([{ ...doc, deletedAt: '2026-01-01' }], 'a'), undefined);
  // The password cannot be checked on this device, so the copy stays closed.
  assert.equal(localCopyFor([{ ...doc, hasSharePassword: true }], 'a'), undefined);
});
