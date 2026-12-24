import assert from 'node:assert/strict';
import test from 'node:test';
import { recentTime } from '../recent-time.ts';

const now = new Date('2026-12-25T12:00:00.000Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

test('recentTime: minutes, then hours, then days, rounded down', () => {
  assert.deepEqual(recentTime(ago(5), now), { unit: 'minute', value: -5 });
  assert.deepEqual(recentTime(ago(119), now), { unit: 'hour', value: -1 });
  assert.deepEqual(recentTime(ago(25 * 60), now), { unit: 'day', value: -1 });
});

test('recentTime: a clock ahead of ours is just now', () => {
  assert.deepEqual(recentTime(ago(-3), now), { unit: 'minute', value: 0 });
});

test('recentTime: a week or more, or an unreadable date, is written as a date', () => {
  assert.equal(recentTime(ago(7 * 24 * 60), now), null);
  assert.equal(recentTime('soon', now), null);
});
