import assert from 'node:assert/strict';
import test from 'node:test';

import { payloadFingerprint } from '../payload-fingerprint.ts';

const body = JSON.stringify({ items: [{ title: 'CV', content: { personalInfo: { fullName: 'A' } } }] });

test('payloadFingerprint is deterministic and sensitive to content', () => {
  assert.equal(payloadFingerprint(body), payloadFingerprint(body));
  assert.notEqual(payloadFingerprint(body), payloadFingerprint(`${body} `));
  assert.match(payloadFingerprint(body), /^[0-9a-f]+:\d+$/);
});
