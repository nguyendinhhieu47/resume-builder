import assert from 'node:assert/strict';
import test from 'node:test';

import { availableFrom, secondsLeft } from '../resend-wait.ts';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const at = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();

test('counts down to the time the server gave, also after a reload', () => {
  const from = availableFrom(at(42), NOW);
  assert.equal(secondsLeft(from, NOW), 42);
  assert.equal(secondsLeft(from, NOW + 1500), 41);
  assert.equal(secondsLeft(from, NOW + 42_000), 0);
  assert.equal(secondsLeft(from, NOW + 99_000), 0);
});

test('a browser clock that is behind never waits more than 60 seconds', () => {
  const from = availableFrom(at(600), NOW);
  assert.equal(secondsLeft(from, NOW), 60);
  assert.equal(secondsLeft(from, NOW + 60_000), 0);
});

test('a browser clock set back while waiting still shows at most 60', () => {
  assert.equal(secondsLeft(availableFrom(at(30), NOW), NOW - 3_600_000), 60);
});

test('nothing to wait for', () => {
  assert.equal(secondsLeft(availableFrom(null, NOW), NOW), 0);
  assert.equal(secondsLeft(availableFrom(undefined, NOW), NOW), 0);
  assert.equal(secondsLeft(availableFrom(at(-10), NOW), NOW), 0);
  assert.equal(secondsLeft(availableFrom('nonsense', NOW), NOW), 0);
});
