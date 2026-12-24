import assert from 'node:assert/strict';
import test from 'node:test';

import { editorHref, publicPath } from '../document-links.ts';
import { makeDoc, makeLetter } from './make-doc.ts';

test('each type opens in its own editor', () => {
  assert.equal(editorHref(makeDoc('cv-1')), '/cv-builder?id=cv-1');
  assert.equal(editorHref(makeLetter('letter-1')), '/cover-letter-builder?id=letter-1');
});

test('checkScore opens the ATS check of a résumé; a letter has none', () => {
  assert.equal(editorHref(makeDoc('cv-1'), { checkScore: true }), '/cv-builder?id=cv-1&tab=ats');
  assert.equal(editorHref(makeLetter('letter-1'), { checkScore: true }), '/cover-letter-builder?id=letter-1');
});

test('the public address uses the owner, else the person here', () => {
  assert.equal(publicPath(makeDoc('cv-1', { ownerUsername: 'an' }), 'guest'), '/r/an/cv-1');
  assert.equal(publicPath(makeDoc('cv-1'), 'guest'), '/r/guest/cv-1');
});
