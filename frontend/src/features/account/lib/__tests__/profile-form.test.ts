import assert from 'node:assert/strict';
import test from 'node:test';

import {
  UNTOUCHED,
  profileChanges,
  profileProblems,
  profileRefused,
  shownProfile,
  type ProfileDraft,
} from '../profile-form.ts';

const account = { name: 'Nguyễn An', username: 'nguyen-an' };
const draft = (part: Partial<ProfileDraft>): ProfileDraft => ({ ...UNTOUCHED, ...part });

test('fields nobody touched follow the account, also when another tab changes it', () => {
  assert.deepEqual(shownProfile(account, UNTOUCHED), account);
  assert.deepEqual(shownProfile({ name: 'An', username: 'an1' }, draft({ name: 'Bình' })), {
    name: 'Bình',
    username: 'an1',
  });
});

test('only what differs from the account is sent, without the spaces around it', () => {
  assert.deepEqual(profileChanges(account, UNTOUCHED), {});
  assert.deepEqual(profileChanges(account, draft({ name: ' Nguyễn An ', username: 'nguyen-an' })), {});
  assert.deepEqual(profileChanges(account, draft({ username: ' an-nguyen ' })), { username: 'an-nguyen' });
  assert.deepEqual(profileChanges(account, draft({ name: '' })), { name: '' });
});

test('an old name outside today’s rules is left alone until it is changed', () => {
  const old = { name: 'A', username: 'guest-old' };
  assert.deepEqual(profileProblems(profileChanges(old, UNTOUCHED)), {});
  assert.deepEqual(profileProblems(profileChanges(old, draft({ name: 'An' }))), {});
});

test('a changed field says what is wrong with it', () => {
  assert.equal(profileProblems({ name: '' }).name?.key, 'nameRequired');
  assert.equal(profileProblems({ name: 'A' }).name?.key, 'nameTooShort');
  // One character, two UTF-16 units: the server counts characters.
  assert.equal(profileProblems({ name: '𠮷' }).name?.key, 'nameTooShort');
  assert.equal(profileProblems({ name: '𠮷'.repeat(100) }).name, undefined);
  assert.equal(profileProblems({ name: 'a'.repeat(101) }).name?.key, 'nameTooLong');
  assert.equal(profileProblems({ username: 'an' }).username?.key, 'usernameLength');
  assert.equal(profileProblems({ username: 'An Nguyen' }).username?.key, 'usernameFormat');
  assert.equal(profileProblems({ username: 'admin' }).username?.key, 'usernameReserved');
});

test('the server’s refusals of a username show at that field, the others under the form', () => {
  for (const [code, key] of [
    ['USERNAME_INVALID', 'usernameInvalid'],
    ['USERNAME_RESERVED', 'usernameReserved'],
    ['USERNAME_TAKEN', 'usernameTaken'],
    ['USERNAME_CHANGE_LIMIT', 'usernameChangeLimit'],
  ]) {
    const refused = profileRefused({ ok: false, code, meta: {} });
    assert.equal(refused.errors.username?.key, key);
    assert.equal(refused.formError, null);
  }
  const outage = profileRefused({ ok: false, code: 'SERVICE_UNAVAILABLE', meta: {} });
  assert.deepEqual(outage.errors, {});
  assert.equal(outage.formError?.key, 'serviceUnavailable');
});
