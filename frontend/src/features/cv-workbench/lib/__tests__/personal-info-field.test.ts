import assert from 'node:assert/strict';
import test from 'node:test';

import { setPersonalInfoField } from '../cv-collection-mutators.ts';

const info = { fullName: 'Lan', title: 'Kế toán', email: '', gender: 'female' as const };

test('setPersonalInfoField removes gender when the empty option is picked', () => {
  const next = setPersonalInfoField(info, 'gender', '');
  assert.equal('gender' in next, false);
  assert.equal(next.fullName, 'Lan');
});

test('setPersonalInfoField ignores an unknown gender value', () => {
  assert.equal('gender' in setPersonalInfoField(info, 'gender', 'x'), false);
});

test('setPersonalInfoField stores date of birth and other text fields as typed', () => {
  const next = setPersonalInfoField(info, 'dateOfBirth', '18/12/1997');
  assert.equal(next.dateOfBirth, '18/12/1997');
  assert.equal(next.gender, 'female');
  assert.equal(setPersonalInfoField(info, 'title', '').title, '');
});
