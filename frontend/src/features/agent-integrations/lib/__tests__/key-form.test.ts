import assert from 'node:assert/strict';
import test from 'node:test';
import { keyFormErrors } from '../key-form.ts';

const scopes = ['documents:read'];

test('keyFormErrors: a name of two characters and one permission pass', () => {
  assert.deepEqual(keyFormErrors('  PC ', scopes), { name: null, scopes: null });
});

test('keyFormErrors: a name that is too short', () => {
  assert.equal(keyFormErrors(' a ', scopes).name, 'short');
});

test('keyFormErrors: the server counts the name in bytes, 120 at most', () => {
  assert.equal(keyFormErrors('a'.repeat(120), scopes).name, null);
  assert.equal(keyFormErrors('a'.repeat(121), scopes).name, 'long');
  assert.equal(keyFormErrors('ế'.repeat(41), scopes).name, 'long');
});

test('keyFormErrors: no permission is refused, because the server would grant them all', () => {
  assert.equal(keyFormErrors('Laptop', []).scopes, 'none');
});
