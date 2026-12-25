import assert from 'node:assert/strict';
import test from 'node:test';

import {
  authErrorKey,
  decideMerge,
  firstInvalid,
  validateLogin,
  validateRegister,
  validateReset,
  workView,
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

const some = { cvs: 2, letters: 0, applications: 1, other: true };
const none = { cvs: 0, letters: 0, applications: 0, other: false };

test('workView: nothing while loading or without work, the counts there are, or only that there is something', () => {
  assert.equal(workView('loading'), null);
  assert.equal(workView(none), null);
  assert.deepEqual(workView('failed'), []);
  assert.deepEqual(workView({ ...none, other: true }), []);
  assert.deepEqual(workView(some), [
    { key: 'guestCvs', count: 2 },
    { key: 'guestApplications', count: 1 },
  ]);
  assert.deepEqual(workView({ ...some, letters: 3 })?.map((part) => part.key), ['guestCvs', 'guestLetters', 'guestApplications']);
});

const press = { isChecked: true, isWarned: false, isEnded: false };
const sends = (keep: boolean | null, shows: GuestLoad) => ({ send: true, keep, shows });
const holds = (reason: 'mergeAsk' | 'mergeUnreachable' | 'guestEnded', shows: GuestLoad) => ({ send: false, reason, shows });

test('decideMerge: the person was asked and the reload works, so their choice is sent', () => {
  assert.deepEqual(decideMerge(some, some, press), sends(true, some));
  assert.deepEqual(decideMerge(some, some, { ...press, isChecked: false }), sends(false, some));
  assert.deepEqual(decideMerge('failed', some, { ...press, isChecked: false }), sends(false, some));
});

test('decideMerge: ticked and the reload fails holds once, then goes on', () => {
  // The token may have expired since the counts loaded: the promise to move no longer holds.
  const warned = { ...press, isWarned: true };
  assert.deepEqual(decideMerge(some, 'failed', press), holds('mergeUnreachable', some));
  assert.deepEqual(decideMerge(some, 'failed', warned), sends(true, some));
  assert.deepEqual(decideMerge('failed', 'failed', press), holds('mergeUnreachable', 'failed'));
  assert.deepEqual(decideMerge('failed', 'failed', warned), sends(true, 'failed'));
  // Submitted before the first load ended, or after a zero that may be stale.
  assert.deepEqual(decideMerge('loading', 'failed', press), holds('mergeUnreachable', 'failed'));
  assert.deepEqual(decideMerge(none, 'failed', press), holds('mergeUnreachable', 'failed'));
  // A box that was never on the page was not ticked either.
  assert.deepEqual(decideMerge('loading', 'failed', warned), holds('mergeAsk', 'failed'));
});

test('decideMerge: an unticked box is sent as is when the reload fails', () => {
  const unticked = { ...press, isChecked: false };
  assert.deepEqual(decideMerge(some, 'failed', unticked), sends(false, some));
  assert.deepEqual(decideMerge('failed', 'failed', unticked), sends(false, 'failed'));
});

test('decideMerge: with nothing there nobody was asked', () => {
  assert.deepEqual(decideMerge('loading', none, press), sends(null, none));
  assert.deepEqual(decideMerge(none, none, press), sends(null, none));
  assert.deepEqual(decideMerge(some, none, press), sends(null, none));
});

test('decideMerge: never sends a choice the person has not been shown', () => {
  for (const isChecked of [true, false]) {
    assert.deepEqual(decideMerge('loading', some, { ...press, isChecked }), holds('mergeAsk', some));
    assert.deepEqual(decideMerge(none, some, { ...press, isChecked }), holds('mergeAsk', some));
  }
});

test('decideMerge: less can be kept than the box says, because the guest session ended', () => {
  const ended = { ...press, isEnded: true };
  const less = { ...some, cvs: 1 };
  assert.deepEqual(decideMerge(some, less, ended), holds('guestEnded', less));
  assert.deepEqual(decideMerge(less, less, ended), sends(true, less));
  assert.deepEqual(decideMerge(some, some, ended), sends(true, some));
  assert.deepEqual(decideMerge(some, none, ended), holds('guestEnded', none));
  assert.deepEqual(decideMerge('failed', none, ended), holds('guestEnded', none));
  assert.deepEqual(decideMerge(none, none, ended), sends(null, none));
  // Nothing was to be kept anyway.
  assert.deepEqual(decideMerge(some, less, { ...ended, isChecked: false }), sends(false, less));
  // It went away in another tab: the box says so, and is asked again.
  assert.deepEqual(decideMerge(some, less, press), holds('mergeAsk', less));
});
