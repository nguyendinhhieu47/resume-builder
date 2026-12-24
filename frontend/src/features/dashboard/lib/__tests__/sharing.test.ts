import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readSharing, sendSharing, sharePasswordProblem, withServerDocument, sharingFailure } from '../sharing.ts';
import { makeDoc } from './make-doc.ts';

test('a password a visitor could never type is refused', () => {
  assert.equal(sharePasswordProblem(''), 'empty');
  for (const bad of [' abc', 'abc ', '\tabc', 'abc\n', '   ']) assert.equal(sharePasswordProblem(bad), 'edgeSpace', bad);
  assert.equal(sharePasswordProblem('mật khẩu có dấu cách'), null);
});

test('the limit is 72 bytes, not characters', () => {
  assert.equal(sharePasswordProblem('a'.repeat(72)), null);
  assert.equal(sharePasswordProblem('a'.repeat(73)), 'tooLong');
  // Three bytes each.
  assert.equal(sharePasswordProblem('ệ'.repeat(24)), null);
  assert.equal(sharePasswordProblem('ệ'.repeat(25)), 'tooLong');
});

test('a change sends only what it changes: a password never says who can open the document', async () => {
  const bodies: unknown[] = [];
  const steps = {
    hasSession: () => true,
    patch: async (body: unknown) => (bodies.push(body), makeDoc('d')),
    mirror: () => 0,
  };
  await sendSharing({ sharePassword: 'secret' }, steps);
  await sendSharing({ sharePassword: '' }, steps);
  await sendSharing({ isPublic: true }, steps);
  assert.deepEqual(bodies, [{ sharePassword: 'secret' }, { sharePassword: '' }, { isPublic: true }]);
});

test('what was read from the server replaces the listed document, and only that one', () => {
  const listed = [makeDoc('a', { isPublic: true, ownerUsername: 'me' }), makeDoc('b', { isPublic: true })];
  const read = makeDoc('a', { isPublic: false, hasSharePassword: true });
  const next = withServerDocument(listed, read);
  assert.equal(next[0].isPublic, false);
  assert.equal(next[0].hasSharePassword, true);
  // The answer for one document does not name its owner.
  assert.equal(next[0].ownerUsername, 'me');
  assert.equal(next[1], listed[1]);
});

test('the sharing state is the one the server answers with', async () => {
  const state = await readSharing({
    hasSession: () => true,
    hasAccount: () => true,
    fetch: async () => makeDoc('d', { isPublic: true, hasSharePassword: true, slug: 'on-server' }),
  });
  assert.deepEqual(state, { isPublic: true, hasSharePassword: true, slug: 'on-server' });
});

test('without any account nothing is on the server, so nothing is public', async () => {
  const state = await readSharing({
    hasSession: () => false,
    hasAccount: () => false,
    fetch: async () => assert.fail('nothing to ask'),
  });
  assert.deepEqual(state, { isPublic: false, hasSharePassword: false });
});

test('a state that cannot be read is an error, never a guess', async () => {
  const offline = async () => {
    throw new TypeError('offline');
  };
  await assert.rejects(readSharing({ hasSession: () => true, hasAccount: () => true, fetch: offline }), /offline/);
});

test('a change the server did not answer is not mirrored', async () => {
  const mirrored: unknown[] = [];
  await assert.rejects(
    sendSharing(
      { isPublic: false },
      {
        hasSession: () => true,
        patch: async () => {
          throw new TypeError('offline');
        },
        mirror: (doc) => mirrored.push(doc),
      },
    ),
  );
  await assert.rejects(
    sendSharing({ isPublic: true }, { hasSession: () => false, patch: async () => assert.fail(), mirror: () => 0 }),
  );
  assert.equal(mirrored.length, 0);
});

test('an answered change is mirrored as the server has it', async () => {
  const saved = makeDoc('d', { isPublic: true });
  const mirrored: unknown[] = [];
  const bodies: unknown[] = [];
  await sendSharing(
    { isPublic: true, sharePassword: undefined },
    {
      hasSession: () => true,
      patch: async (body) => (bodies.push(body), saved),
      mirror: (doc) => mirrored.push(doc),
    },
  );
  assert.deepEqual(mirrored, [saved]);
  assert.deepEqual(bodies, [{ isPublic: true }]);
});

test('a refusal for want of a confirmed address is explained, not shown as an error', () => {
  const refused = new Error('translated', { cause: { code: 'EMAIL_NOT_VERIFIED' } });
  assert.deepEqual(sharingFailure(refused, 'unknown', 'fallback'), { refusal: { emailThen: 'unknown' } });
  assert.deepEqual(sharingFailure(new Error('translated'), 'settled', 'fallback'), { error: 'translated' });
  assert.deepEqual(sharingFailure('broken', 'settled', 'fallback'), { error: 'fallback' });
});
