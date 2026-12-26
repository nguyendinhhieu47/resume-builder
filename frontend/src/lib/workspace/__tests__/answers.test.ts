import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApplicationListAnswer, DocumentAnswer, DocumentListAnswer } from '../answers.ts';

const document = { id: 'd1', docType: 'resume', title: '', updatedAt: '2026-01-01T00:00:00Z', content: {} };

test('a document with half-typed or unknown content is taken as it is', () => {
  const odd = { ...document, content: { personalInfo: { email: 'half@' }, later: [1] }, addedLater: true };
  assert.deepEqual(DocumentAnswer.parse(odd), odd);
});

test('an answer that is no document is refused', () => {
  for (const wrong of [{}, { ...document, id: '' }, { ...document, content: null }, { ...document, docType: 'page' }]) {
    assert.equal(DocumentAnswer.safeParse(wrong).success, false);
  }
  assert.equal(DocumentListAnswer.safeParse({ items: null }).success, false);
  assert.equal(ApplicationListAnswer.safeParse({ items: [{ id: 'a' }] }).success, false);
});
