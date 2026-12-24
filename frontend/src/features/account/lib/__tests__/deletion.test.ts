import assert from 'node:assert/strict';
import test from 'node:test';

import { checkSession, countLosses, deleteForGood, isUnsureAfter, type Deletion } from '../deletion.ts';

const doc = (docType: 'resume' | 'cover_letter') => ({ docType });

test('counts CVs and letters apart, those in the trash included', () => {
  assert.deepEqual(countLosses([[doc('resume'), doc('cover_letter')], [doc('resume')]], [{}, {}, {}]), {
    cvs: 2,
    letters: 1,
    applications: 3,
  });
  assert.deepEqual(countLosses([[], []], []), { cvs: 0, letters: 0, applications: 0 });
});

test('a list that could not be loaded gives no number, never a wrong one', () => {
  assert.deepEqual(countLosses([[doc('resume')], null], [{}]), { cvs: null, letters: null, applications: 1 });
  assert.deepEqual(countLosses([[], []], null), { cvs: 0, letters: 0, applications: null });
});

const refused = (code: string) => ({ ok: false, code, meta: {} }) as const;
const lost = () => Promise.reject(new Error('Failed to fetch'));
const answers = (code: string) => Promise.reject(Object.assign(new Error(code), { status: 401, code }));
const mustNotRun = () => Promise.reject(new Error('must not run'));

test('an answer to the deletion is taken as it is', async () => {
  assert.deepEqual(await deleteForGood(async () => ({ ok: true, data: null }), mustNotRun, false), { outcome: 'deleted' });
  for (const code of ['CURRENT_PASSWORD_WRONG', 'RATE_LIMITED', 'SESSION_INVALID']) {
    const refusal = refused(code);
    assert.deepEqual(await deleteForGood(async () => refusal, mustNotRun, false), { outcome: 'refused', refusal });
  }
});

test('without an answer, the session decides', async () => {
  // Lost in the browser, timed out on the server, or answered by a gateway in between.
  for (const act of [lost, async () => refused('SERVICE_UNAVAILABLE'), async () => refused('UNKNOWN_ERROR')]) {
    assert.deepEqual(await deleteForGood(act, async () => 'user-gone', false), { outcome: 'deleted' });
    assert.deepEqual(await deleteForGood(act, async () => 'ended', false), { outcome: 'ended' });
    assert.deepEqual(await deleteForGood(act, async () => 'valid', false), { outcome: 'not-deleted' });
    assert.deepEqual(await deleteForGood(act, async () => 'unknown', false), {
      outcome: 'unanswered',
      refusal: refused('SERVICE_UNAVAILABLE'),
    });
  }
});

test('trying again after no answer: a refused session is the end then, too', async () => {
  assert.deepEqual(await deleteForGood(async () => refused('SESSION_INVALID'), mustNotRun, true), { outcome: 'ended' });
  assert.deepEqual(await deleteForGood(async () => refused('USER_NOT_FOUND'), mustNotRun, true), { outcome: 'deleted' });
  const wrong = refused('CURRENT_PASSWORD_WRONG');
  assert.deepEqual(await deleteForGood(async () => wrong, mustNotRun, true), { outcome: 'refused', refusal: wrong });
});

test('trying again after no answer: a token refused after a refresh proves nothing', async () => {
  // Another tab was renewing the token, so the retry went out with the old one. Taking that for the
  // end would clear this browser's data while the account is still there.
  const expired = async () => refused('UNAUTHORIZED');
  assert.deepEqual(await deleteForGood(expired, async () => 'unknown', true), {
    outcome: 'unanswered',
    refusal: refused('SERVICE_UNAVAILABLE'),
  });
  assert.deepEqual(await deleteForGood(expired, async () => 'valid', true), { outcome: 'not-deleted' });
  assert.deepEqual(await deleteForGood(expired, async () => 'ended', true), { outcome: 'ended' });
  assert.deepEqual(await deleteForGood(expired, async () => 'user-gone', true), { outcome: 'deleted' });
});

test('unsure until an answer proves that the account exists', () => {
  const wrong: Deletion = { outcome: 'refused', refusal: refused('CURRENT_PASSWORD_WRONG') };
  const limited: Deletion = { outcome: 'refused', refusal: refused('RATE_LIMITED') };
  const lostAgain: Deletion = { outcome: 'unanswered', refusal: refused('SERVICE_UNAVAILABLE') };
  for (const before of [true, false]) {
    assert.equal(isUnsureAfter(lostAgain, before), true);
    assert.equal(isUnsureAfter(wrong, before), false);
    assert.equal(isUnsureAfter({ outcome: 'not-deleted' }, before), false);
    // The limit is checked before the account is looked up.
    assert.equal(isUnsureAfter(limited, before), before);
  }
});

test('a backend that still remembers the session says the user is gone', async () => {
  assert.equal(await checkSession(() => answers('USER_NOT_FOUND'), mustNotRun), 'user-gone');
});

test('a backend that does not remember it only refuses the session', async () => {
  assert.equal(await checkSession(() => answers('SESSION_INVALID'), mustNotRun), 'ended');
});

test('an expired access token: the refresh decides, and the account after it', async () => {
  const expired = () => answers('UNAUTHORIZED');
  assert.equal(await checkSession(expired, async () => 'refused'), 'ended');
  assert.equal(await checkSession(expired, async () => 'unavailable'), 'unknown');

  const then = (second: () => Promise<unknown>) => {
    const steps = [expired, second];
    return () => steps.shift()!();
  };
  assert.equal(await checkSession(then(async () => ({ id: 'u' })), async () => 'refreshed'), 'valid');
  assert.equal(await checkSession(then(() => answers('SESSION_INVALID')), async () => 'refreshed'), 'ended');
  // Another tab was renewing the token: its cookies may not be here yet.
  assert.equal(await checkSession(then(expired), async () => 'refreshed'), 'unknown');
});

test('a session that still works is valid', async () => {
  assert.equal(await checkSession(async () => ({ id: 'u' }), mustNotRun), 'valid');
});

test('a check that is not answered proves nothing', async () => {
  assert.equal(await checkSession(lost, mustNotRun), 'unknown');
  for (const code of ['AUTH_CHECK_FAILED', 'RATE_LIMITED', 'UNKNOWN_ERROR']) {
    assert.equal(await checkSession(() => answers(code), mustNotRun), 'unknown');
  }
});
