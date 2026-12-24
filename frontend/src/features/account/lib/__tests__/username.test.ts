import assert from 'node:assert/strict';
import test from 'node:test';

import { usernameProblem } from '../username.ts';

// The cases of TestValidateUsername in backend/internal/modules/identity/domain/username_test.go.
test('accepts what the server accepts', () => {
  for (const name of ['an1', 'abc', 'nguyen-an', 'a-b-c', '123', 'a'.repeat(40), 'guesting', 'admin-an']) {
    assert.equal(usernameProblem(name), null, name);
  }
});

test('refuses a name that is too short or too long', () => {
  for (const name of ['', 'ab', 'a'.repeat(41)]) assert.equal(usernameProblem(name), 'length', name);
});

test('refuses anything but lowercase letters, digits and single hyphens inside', () => {
  for (const name of ['-an', 'an-', 'a--n', 'Nguyen', 'an_b', 'an b', ' an1', 'an1\n', 'nguyễn']) {
    assert.equal(usernameProblem(name), 'format', JSON.stringify(name));
  }
});

test('refuses the reserved names and the guest- prefix', () => {
  const reserved = `account admin administrator api app auth billing blog contact dashboard docs documents
    ezcv guest help home info login logout mail moderator null official pricing privacy public register
    root security settings share staff status support system team terms undefined www guest-abc`;
  for (const name of reserved.split(/\s+/)) assert.equal(usernameProblem(name), 'reserved', name);
});
