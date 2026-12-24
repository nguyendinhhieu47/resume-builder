import assert from 'node:assert/strict';
import test from 'node:test';

import { countLosses, deleteForGood } from '../deletion.ts';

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
const neverAsked = () => Promise.reject(new Error('must not ask'));

test('a plain answer is taken as it is', async () => {
  assert.deepEqual(await deleteForGood(async () => ({ ok: true, data: null }), neverAsked), { ok: true, data: null });
  const wrong = refused('PASSWORD_INCORRECT');
  assert.equal(await deleteForGood(async () => wrong, neverAsked), wrong);
});

test('when the answer is lost on the way, the account itself says whether it is gone', async () => {
  for (const act of [lost, async () => refused('SERVICE_UNAVAILABLE')]) {
    assert.deepEqual(await deleteForGood(act, () => Promise.reject(refused('USER_NOT_FOUND'))), { ok: true, data: null });
    assert.deepEqual(await deleteForGood(act, async () => ({ id: 'still here' })), refused('SERVICE_UNAVAILABLE'));
  }
});

test('an outage or an ended session is no proof that the account is gone', async () => {
  for (const code of ['UNAUTHORIZED', 'SESSION_INVALID', 'SERVICE_UNAVAILABLE']) {
    assert.deepEqual(await deleteForGood(lost, () => Promise.reject(refused(code))), refused('SERVICE_UNAVAILABLE'));
  }
  assert.deepEqual(await deleteForGood(lost, lost), refused('SERVICE_UNAVAILABLE'));
});
