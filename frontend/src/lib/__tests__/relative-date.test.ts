import assert from 'node:assert/strict';
import test from 'node:test';

import { relativeDate } from '../relative-date.ts';

// Local times, so that "yesterday" means the same on every machine.
const now = new Date(2026, 11, 25, 15, 0, 0);
const ago = (...date: [number, number, number, number, number]) => relativeDate(new Date(...date).toISOString(), 'vi', now);

test('minutes, hours and days in words', () => {
  assert.equal(ago(2026, 11, 25, 14, 55), '5 phút trước');
  assert.equal(ago(2026, 11, 25, 13, 0), '2 giờ trước');
  assert.equal(ago(2026, 11, 22, 23, 0), '3 ngày trước');
});

test('yesterday is the day before, not 24 hours ago', () => {
  assert.equal(ago(2026, 11, 24, 23, 30), 'hôm qua');
  assert.equal(ago(2026, 11, 24, 1, 0), 'hôm qua');
});

test('shortly after midnight the evening before is still hours ago', () => {
  const night = new Date(2026, 11, 25, 1, 0);
  assert.equal(relativeDate(new Date(2026, 11, 24, 23, 0).toISOString(), 'vi', night), '2 giờ trước');
  assert.equal(relativeDate(new Date(2026, 11, 24, 12, 0).toISOString(), 'vi', night), 'hôm qua');
});

test('under a minute, or a clock slightly ahead: just now', () => {
  assert.equal(ago(2026, 11, 25, 15, 0), null);
  assert.equal(relativeDate(new Date(now.getTime() + 20_000).toISOString(), 'vi', now), null);
  assert.equal(relativeDate(new Date(now.getTime() + 180_000).toISOString(), 'vi', now), null);
});

test('after a week the date itself', () => {
  assert.equal(ago(2026, 11, 18, 15, 0), '7 ngày trước');
  assert.match(ago(2026, 11, 17, 15, 0) ?? '', /17.*2026/);
  assert.equal(relativeDate(new Date(2026, 11, 1).toISOString(), 'vi', now, (date) => `ngày ${date.getDate()}`), 'ngày 1');
});

test('speaks the language of the page', () => {
  const twoHours = new Date(2026, 11, 25, 13, 0).toISOString();
  assert.equal(relativeDate(twoHours, 'en', now), '2 hours ago');
  assert.equal(relativeDate(twoHours, 'ja', now), '2 時間前');
});

test('a broken date shows nothing', () => {
  assert.equal(relativeDate('not a date', 'vi', now), '');
});
