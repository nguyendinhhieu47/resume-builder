import assert from 'node:assert/strict';
import test from 'node:test';

import {
  authErrorKey,
  decideMerge,
  firstInvalid,
  mergeSummary,
  mergeView,
  validateLogin,
  validateRegister,
  validateReset,
  type GuestLoad,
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

test('register: a name is counted in characters, as the server and the account page do', () => {
  assert.equal(validateRegister({ ...register, name: '𠮷' }).name, 'nameTooShort'); // 2 UTF-16 units
  assert.equal(validateRegister({ ...register, name: '𠮷'.repeat(100) }).name, undefined);
  assert.equal(validateRegister({ ...register, name: '𠮷'.repeat(101) }).name, 'nameTooLong');
  assert.equal(validateRegister({ ...register, name: ` ${'a'.repeat(100)} ` }).name, undefined);
});

test('register: the server takes at most 72 bytes of password', () => {
  const password = 'ậ'.repeat(25); // 75 bytes, 25 characters
  assert.equal(validateRegister({ ...register, password, confirmPassword: password }).password, 'passwordTooLong');
  const fits = 'a'.repeat(72);
  assert.deepEqual(validateRegister({ ...register, password: fits, confirmPassword: fits }), {});
});

test('register: the minimum is 8 characters as the server counts them', () => {
  const password = '😀'.repeat(4); // 8 UTF-16 units
  assert.equal(validateRegister({ ...register, password, confirmPassword: password }).password, 'passwordTooShort');
  const fits = '😀'.repeat(8);
  assert.deepEqual(validateRegister({ ...register, password: fits, confirmPassword: fits }), {});
});

test('reset: a whole code and a password the server takes', () => {
  assert.deepEqual(validateReset({ code: '', password: '' }), { code: 'codeRequired', password: 'passwordRequired' });
  assert.deepEqual(validateReset({ code: '12345', password: '1234567' }), {
    code: 'codeIncomplete',
    password: 'passwordTooShort',
  });
  assert.equal(validateReset({ code: '123456', password: 'ậ'.repeat(25) }).password, 'passwordTooLong');
  assert.deepEqual(validateReset({ code: '123 456', password: '12345678' }), {});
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
  assert.equal(key('Registration was not answered'), 'registrationUnanswered');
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

const data = { documentsCount: 2, applicationsCount: 1 };
const none = { documentsCount: 0, applicationsCount: 0 };

test('mergeView: no checkbox while loading or with nothing, one without counts when unknown', () => {
  assert.equal(mergeView('loading'), null);
  assert.equal(mergeView(none), null);
  assert.deepEqual(mergeView('failed'), { key: 'mergeUnknown' });
  assert.equal(mergeView(data)?.key, 'mergeBoth');
});

const sends = (mergeGuest: boolean, shows: GuestLoad) => ({ send: true, mergeGuest, shows });
const holds = (reason: 'ask' | 'unreachable', shows: GuestLoad) => ({ send: false, reason, shows });

test('decideMerge: the person was asked and the reload works, so their choice is sent', () => {
  assert.deepEqual(decideMerge(data, data, true, false), sends(true, data));
  assert.deepEqual(decideMerge(data, data, false, false), sends(false, data));
  assert.deepEqual(decideMerge('failed', data, false, false), sends(false, data));
});

test('decideMerge: ticked and the reload fails holds once, then goes on', () => {
  // The token may have expired since the counts loaded: the promise to move no longer holds.
  assert.deepEqual(decideMerge(data, 'failed', true, false), holds('unreachable', data));
  assert.deepEqual(decideMerge(data, 'failed', true, true), sends(true, data));
  assert.deepEqual(decideMerge('failed', 'failed', true, false), holds('unreachable', 'failed'));
  assert.deepEqual(decideMerge('failed', 'failed', true, true), sends(true, 'failed'));
  // Submitted before the first load ended, or after a zero that may be stale.
  assert.deepEqual(decideMerge('loading', 'failed', true, false), holds('unreachable', 'failed'));
  assert.deepEqual(decideMerge(none, 'failed', true, false), holds('unreachable', 'failed'));
});

test('decideMerge: an unticked box is sent as is when the reload fails', () => {
  assert.deepEqual(decideMerge(data, 'failed', false, false), sends(false, data));
  assert.deepEqual(decideMerge('failed', 'failed', false, false), sends(false, 'failed'));
});

test('decideMerge: nothing to keep is sent as false, as before', () => {
  assert.deepEqual(decideMerge('loading', none, true, false), sends(false, none));
  assert.deepEqual(decideMerge(data, none, true, false), sends(false, none));
});

test('decideMerge: never sends a choice the person has not been shown', () => {
  assert.deepEqual(decideMerge('loading', data, true, false), holds('ask', data));
  assert.deepEqual(decideMerge(none, data, true, false), holds('ask', data));
});
