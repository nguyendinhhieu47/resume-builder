import assert from 'node:assert/strict';
import test from 'node:test';

import { documentStatus } from '../document-status.ts';
import { makeDoc, makeLetter } from './make-doc.ts';

test('a score decides the colour and the kind of a résumé', () => {
  const of = (atsScore: number | null) => documentStatus(makeDoc('cv', { atsScore }));
  assert.deepEqual(of(85), { kind: 'ready', role: 'success', score: 85 });
  assert.deepEqual(of(84), { kind: 'needsWork', role: 'warning', score: 84 });
  assert.deepEqual(of(64), { kind: 'needsWork', role: 'attention', score: 64 });
});

// The server stores NULL until the builder saves a score, so 0 can only be a computed one.
test('null is unscored; 0 is a low score', () => {
  assert.deepEqual(documentStatus(makeDoc('cv', { atsScore: null })), { kind: 'unscored', role: 'neutral' });
  assert.deepEqual(documentStatus(makeDoc('cv', { atsScore: 0 })), { kind: 'needsWork', role: 'attention', score: 0 });
});

test('a stored record without the field is unscored too', () => {
  const doc = makeDoc('cv', { atsScore: undefined as unknown as null });
  assert.equal(documentStatus(doc).kind, 'unscored');
});

test('a cover letter has no score, whatever it carries', () => {
  assert.deepEqual(documentStatus(makeLetter('letter', { atsScore: 90 })), { kind: 'letter', role: 'letter' });
});
