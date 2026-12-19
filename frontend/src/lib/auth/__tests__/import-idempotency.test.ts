import assert from 'node:assert/strict';
import test from 'node:test';

import { payloadFingerprint, resolveImportKey } from '../import-idempotency.ts';

const body = JSON.stringify({ items: [{ title: 'CV', content: { personalInfo: { fullName: 'A' } } }] });

test('a retry of the same import run reuses the stored key', () => {
  let minted = 0;
  const mint = () => `key-${++minted}`;
  const first = resolveImportKey(null, 'guest-1', payloadFingerprint(body), mint);
  const retry = resolveImportKey(first, 'guest-1', payloadFingerprint(body), mint);
  assert.equal(first.key, 'key-1');
  assert.equal(retry.key, 'key-1');
  assert.equal(minted, 1);
});

test('a different guest or payload starts a new run with a new key', () => {
  const stored = { guestId: 'guest-1', fingerprint: payloadFingerprint(body), key: 'key-1' };
  const otherGuest = resolveImportKey(stored, 'guest-2', stored.fingerprint, () => 'key-2');
  assert.deepEqual(otherGuest, { guestId: 'guest-2', fingerprint: stored.fingerprint, key: 'key-2' });

  const edited = JSON.stringify({ items: [{ title: 'CV (edited)' }] });
  const otherPayload = resolveImportKey(stored, 'guest-1', payloadFingerprint(edited), () => 'key-3');
  assert.equal(otherPayload.key, 'key-3');
});

test('a malformed stored record is ignored', () => {
  const fp = payloadFingerprint(body);
  const broken = { guestId: 'guest-1', fingerprint: fp } as unknown as Parameters<typeof resolveImportKey>[0];
  assert.equal(resolveImportKey(broken, 'guest-1', fp, () => 'fresh').key, 'fresh');
});

test('payloadFingerprint is deterministic and sensitive to content', () => {
  assert.equal(payloadFingerprint(body), payloadFingerprint(body));
  assert.notEqual(payloadFingerprint(body), payloadFingerprint(`${body} `));
  assert.match(payloadFingerprint(body), /^[0-9a-f]+:\d+$/);
});
