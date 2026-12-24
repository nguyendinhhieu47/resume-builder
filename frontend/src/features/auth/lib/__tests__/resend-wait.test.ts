import assert from 'node:assert/strict';
import test from 'node:test';

import { availableFrom, createResendWaits, secondsLeft } from '../resend-wait.ts';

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

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  let writes = 0;
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes++;
      items.set(key, value);
    },
    writes: () => writes,
  };
}

test('reading how long is left stores nothing and always answers the same', () => {
  const storage = memoryStorage();
  const waits = createResendWaits(() => storage);
  assert.equal(waits.from(at(600), NOW), NOW + 60_000);
  assert.equal(waits.from(at(600), NOW), NOW + 60_000);
  assert.equal(storage.writes(), 0);
  // Not remembered by reading either: only `start` fixes the moment.
  assert.equal(waits.from(at(600), NOW + 5000), NOW + 65_000);
});

test('a wait cut short runs out, and does not start anew after a reload', () => {
  const storage = memoryStorage();
  const waits = createResendWaits(() => storage);
  waits.start(at(600), NOW);
  assert.equal(waits.from(at(600), NOW + 20_000), NOW + 60_000);

  const reloaded = createResendWaits(() => storage);
  reloaded.start(at(600), NOW + 30_000);
  assert.equal(reloaded.from(at(600), NOW + 30_000), NOW + 60_000);
  // Another code has its own wait.
  reloaded.start(at(900), NOW + 30_000);
  assert.equal(reloaded.from(at(900), NOW + 30_000), NOW + 90_000);
});

test('a time that needs no cutting is not stored', () => {
  const storage = memoryStorage();
  const waits = createResendWaits(() => storage);
  for (const time of [at(42), at(-10), null, undefined, 'nonsense']) waits.start(time, NOW);
  assert.equal(storage.writes(), 0);
  assert.equal(waits.from(at(42), NOW), NOW + 42_000);
  assert.equal(waits.from(null, NOW), 0);
});

test('blocked or broken storage: remembered for as long as the page', () => {
  const blocked = createResendWaits(() => {
    throw new Error('SecurityError');
  });
  blocked.start(at(600), NOW);
  assert.equal(blocked.from(at(600), NOW + 20_000), NOW + 60_000);
  const broken = createResendWaits(() => memoryStorage({ ezcv_resend_from: '{' }));
  broken.start(at(600), NOW);
  assert.equal(broken.from(at(600), NOW + 20_000), NOW + 60_000);
});
