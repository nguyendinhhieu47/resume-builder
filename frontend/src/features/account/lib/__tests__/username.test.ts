import assert from 'node:assert/strict';
import test from 'node:test';

import { usernameProblem } from '../username.ts';

// The cases of TestValidateUsername in backend/internal/modules/identity/domain/username_test.go.
test('lets through what the server accepts', () => {
  for (const name of ['an1', 'abc', 'nguyen-an', 'a-b-c', '123', 'a'.repeat(40), 'guesting', 'admin-an']) {
    assert.equal(usernameProblem(name), null, name);
  }
});

test('refuses anything but lowercase letters, digits and single hyphens inside', () => {
  for (const name of ['-an', 'an-', 'a--n', 'Nguyen', 'an_b', 'an b', ' an1', 'an1\n', 'nguyễn']) {
    assert.equal(usernameProblem(name), 'format', JSON.stringify(name));
  }
  assert.equal(usernameProblem(''), 'length');
});

test('leaves the length and the reserved names to the server: it may be a name the person had before', () => {
  for (const name of [`${'a'.repeat(50)}-1f2e`, 'guest-1f2e', 'ab', 'support']) {
    assert.equal(usernameProblem(name), null, name);
  }
});
