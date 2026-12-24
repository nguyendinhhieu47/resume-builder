import assert from 'node:assert/strict';
import test from 'node:test';
import { expiryState } from '../token-expiry.ts';

const now = new Date('2026-12-25T12:00:00.000Z');
const ahead = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();

test('expiryState: no expiry date never expires', () => {
  assert.deepEqual(expiryState(null, now), { kind: 'never' });
  assert.deepEqual(expiryState(undefined, now), { kind: 'never' });
});

test('expiryState: a past date, and this very moment, are expired', () => {
  assert.deepEqual(expiryState(ahead(-1), now), { kind: 'expired' });
  assert.deepEqual(expiryState(ahead(0), now), { kind: 'expired' });
});

test('expiryState: days left are rounded up', () => {
  assert.deepEqual(expiryState(ahead(36 * 60), now), { kind: 'days', days: 2 });
  assert.deepEqual(expiryState(ahead(20), now), { kind: 'days', days: 1 });
  assert.deepEqual(expiryState(ahead(90 * 24 * 60), now), { kind: 'days', days: 90 });
});

test('expiryState: an unreadable date is not promised to last', () => {
  assert.deepEqual(expiryState('soon', now), { kind: 'expired' });
});
