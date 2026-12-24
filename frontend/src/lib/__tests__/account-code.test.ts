import assert from 'node:assert/strict';
import test from 'node:test';

import { nextCodeInput, normalizeCode } from '../account-code.ts';

// The cases of TestNormalizeCode in backend/internal/modules/identity/domain/challenge_test.go.
test('normalizeCode accepts a code as people type or paste it', () => {
  const accepted = [
    '123456', ' 123 456 ', '123-456', '１２３４５６',
    '123\u3000456', '123\u00a0456', '１２３－４５６', '123456\n',
  ];
  for (const raw of accepted) assert.equal(normalizeCode(raw), '123456', JSON.stringify(raw));
});

test('normalizeCode refuses anything that is not exactly six digits', () => {
  for (const raw of ['12345', '1234567', '12a456', '', '   ', '12.456', '١٢٣٤٥٦']) {
    assert.equal(normalizeCode(raw), null, JSON.stringify(raw));
  }
});

test('nextCodeInput keeps digits only and completes on the sixth', () => {
  assert.deepEqual(nextCodeInput('', '1'), { value: '1', completed: null });
  assert.deepEqual(nextCodeInput('12345', '123456'), { value: '123456', completed: '123456' });
  assert.deepEqual(nextCodeInput('', '123 456'), { value: '123456', completed: '123456' });
  assert.deepEqual(nextCodeInput('', '１２３４５６'), { value: '123456', completed: '123456' });
  assert.deepEqual(nextCodeInput('12', '12a'), { value: '12', completed: null });
});

test('nextCodeInput completes once per code, and again only after a change', () => {
  assert.equal(nextCodeInput('123456', '123456 ').completed, null);
  const shorter = nextCodeInput('123456', '12345');
  assert.deepEqual(shorter, { value: '12345', completed: null });
  assert.equal(nextCodeInput(shorter.value, '123456').completed, '123456');
  // The whole code replaced at once, as after select all and paste.
  assert.equal(nextCodeInput('123456', '654321').completed, '654321');
});

test('nextCodeInput: a seventh digit changes nothing, and too many at once never complete', () => {
  assert.deepEqual(nextCodeInput('123456', '1293456'), { value: '123456', completed: null });
  assert.deepEqual(nextCodeInput('', '1234567'), { value: '123456', completed: null });
});
