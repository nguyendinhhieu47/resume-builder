import assert from 'node:assert/strict';
import test from 'node:test';
import { cx } from '../cx.ts';

test('cx joins the truthy parts with one space', () => {
  assert.equal(cx('a', 'b', 'c'), 'a b c');
});

test('cx ignores false, null, undefined and empty strings', () => {
  assert.equal(cx('a', false, null, undefined, '', 'b'), 'a b');
});

test('cx of nothing is an empty string', () => {
  assert.equal(cx(), '');
});
