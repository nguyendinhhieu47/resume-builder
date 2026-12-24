import assert from 'node:assert/strict';
import test from 'node:test';
import { isAlreadyRevoked, isSignedOut, needsGuestSession, panelView } from '../session.ts';

const view = { hydrated: true, user: { isAnonymous: false }, wasSignedIn: true, refused: false };

test('isSignedOut: only a 401; an unreachable auth service is an outage', () => {
  assert.equal(isSignedOut({ status: 401, code: 'UNAUTHORIZED' }), true);
  assert.equal(isSignedOut({ status: 503, code: 'AUTH_UNAVAILABLE' }), false);
  assert.equal(isSignedOut({ status: 403 }), false);
  assert.equal(isSignedOut(new TypeError('Failed to fetch')), false);
  assert.equal(isSignedOut(null), false);
});

test('isAlreadyRevoked: only the server saying the key is not there', () => {
  assert.equal(isAlreadyRevoked({ status: 404, code: 'TOKEN_NOT_FOUND' }), true);
  assert.equal(isAlreadyRevoked({ status: 404, code: 'UNKNOWN_ERROR' }), false);
});

test('needsGuestSession: only the builder pairing may start a guest account', () => {
  assert.equal(needsGuestSession('/agent/pairings'), true);
  assert.equal(needsGuestSession('/me/tokens'), false);
});

test('panelView: who sees what', () => {
  assert.equal(panelView({ ...view, hydrated: false }), 'unknown');
  assert.equal(panelView(view), 'signed-in');
  assert.equal(panelView({ ...view, user: null, wasSignedIn: false }), 'guest');
  assert.equal(panelView({ ...view, user: { isAnonymous: true }, wasSignedIn: false }), 'guest');
});

test('panelView: a session that ended on this page is said, not shown as a guest visit', () => {
  assert.equal(panelView({ ...view, refused: true }), 'ended');
  assert.equal(panelView({ ...view, user: null }), 'ended');
  assert.equal(panelView({ ...view, user: null, wasSignedIn: false, refused: true }), 'ended');
});
