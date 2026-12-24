import assert from 'node:assert/strict';
import test from 'node:test';

import {
  authErrorKey,
  firstInvalid,
  mergeSummary,
  validateLogin,
  validateRegister,
} from '../auth-form.ts';

const register = { name: 'An', email: 'a@b.co', password: '12345678', confirmPassword: '12345678' };

test('login: empty fields are required', () => {
  assert.deepEqual(validateLogin({ email: '', password: '' }), {
    email: 'emailRequired',
    password: 'passwordRequired',
  });
});

test('login: follows the request schema', () => {
  assert.deepEqual(validateLogin({ email: 'nope', password: '1234567' }), {
    email: 'emailInvalid',
    password: 'passwordTooShort',
  });
  assert.equal(validateLogin({ email: 'a@b.co', password: 'x'.repeat(129) }).password, 'passwordTooLong');
  assert.equal(validateLogin({ email: `${'a'.repeat(251)}@b.co`, password: '12345678' }).email, 'emailTooLong');
  assert.deepEqual(validateLogin({ email: 'a@b.co', password: '12345678' }), {});
});

test('register: every field', () => {
  assert.deepEqual(validateRegister({ name: '  ', email: '', password: '', confirmPassword: '' }), {
    name: 'nameRequired',
    email: 'emailRequired',
    password: 'passwordRequired',
    confirmPassword: 'confirmRequired',
  });
  assert.equal(validateRegister({ ...register, name: ' A ' }).name, 'nameTooShort');
  assert.equal(validateRegister({ ...register, name: 'a'.repeat(101) }).name, 'nameTooLong');
  assert.equal(validateRegister({ ...register, confirmPassword: '87654321' }).confirmPassword, 'passwordMismatch');
  assert.deepEqual(validateRegister(register), {});
});

test('register: the server takes at most 72 bytes of password', () => {
  const password = 'ậ'.repeat(25); // 75 bytes, 25 characters
  assert.equal(validateRegister({ ...register, password, confirmPassword: password }).password, 'passwordTooLong');
  const fits = 'a'.repeat(72);
  assert.deepEqual(validateRegister({ ...register, password: fits, confirmPassword: fits }), {});
});

test('firstInvalid follows the order on screen', () => {
  assert.equal(firstInvalid({ password: 'passwordRequired', email: 'emailRequired' }, ['name', 'email', 'password']), 'email');
  assert.equal(firstInvalid({}, ['email']), undefined);
});

test('server messages become translation keys, unknown ones the fallback', () => {
  const key = (error?: string) => authErrorKey(error, 'signInFailed');
  assert.equal(key('Invalid email or password'), 'invalidCredentials');
  assert.equal(key('Email already registered'), 'emailTaken');
  assert.equal(key('This session is already linked to a registered account'), 'alreadyRegistered');
  assert.equal(key('Too many login attempts for this account; please try again later'), 'tooManyAttempts');
  assert.equal(key('Too many registration attempts; please try again later'), 'tooManyAttempts');
  assert.equal(key('Authentication service is currently unavailable'), 'serviceUnavailable');
  assert.equal(key('Password must be at most 72 bytes'), 'passwordTooLong');
  assert.equal(key('Valid email address is required'), 'emailInvalid');
  // The action's own fallback, sent for any failure without a message: not a wrong password.
  assert.equal(key('Invalid credentials'), 'signInFailed');
  assert.equal(key(undefined), 'signInFailed');
});

test('mergeSummary names only what the guest has', () => {
  assert.equal(mergeSummary(null), null);
  assert.equal(mergeSummary({ documentsCount: 0, applicationsCount: 0 }), null);
  assert.deepEqual(mergeSummary({ documentsCount: 4, applicationsCount: 7 }), {
    key: 'mergeBoth',
    values: { docs: 4, apps: 7 },
  });
  assert.deepEqual(mergeSummary({ documentsCount: 1, applicationsCount: 0 }), {
    key: 'mergeDocs',
    values: { docs: 1 },
  });
  assert.deepEqual(mergeSummary({ documentsCount: 0, applicationsCount: 2 }), {
    key: 'mergeApps',
    values: { apps: 2 },
  });
});
