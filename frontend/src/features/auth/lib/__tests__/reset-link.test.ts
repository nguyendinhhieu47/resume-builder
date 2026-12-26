import assert from 'node:assert/strict';
import test from 'node:test';

import { readResetToken } from '../reset-link.ts';

test('the token of a reset email is read from the address', () => {
  assert.equal(readResetToken('#token=abc-_9'), 'abc-_9');
  assert.equal(readResetToken('#token='), '', 'a link that lost its token is no first visit');
  assert.equal(readResetToken(''), null);
  assert.equal(readResetToken('#main'), null);
});
