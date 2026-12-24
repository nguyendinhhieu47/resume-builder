import assert from 'node:assert/strict';
import test from 'node:test';

import { countDocuments, filterDocuments, parseDocumentFilter } from '../document-filter.ts';
import { makeDoc, makeLetter } from './make-doc.ts';

const docs = [
  makeDoc('cv-1', { title: 'Backend Engineer – Shopee', slug: 'backend-1', templateId: 'swiss-grid' }),
  makeDoc('cv-2', { title: 'Kế toán', slug: 'ke-toan-2' }),
  makeLetter('letter-1', { title: 'Thư gửi Shopee', slug: 'thu-3' }),
];
const ids = (list: typeof docs) => list.map((doc) => doc.id);

test('the filter in the URL: known values, else all', () => {
  assert.equal(parseDocumentFilter('trash'), 'trash');
  assert.equal(parseDocumentFilter('cover_letter'), 'cover_letter');
  assert.equal(parseDocumentFilter('resume'), 'resume');
  assert.equal(parseDocumentFilter('bogus'), 'all');
  assert.equal(parseDocumentFilter(null), 'all');
});

test('filters by type; all and trash keep both', () => {
  assert.deepEqual(ids(filterDocuments(docs, 'resume', '')), ['cv-1', 'cv-2']);
  assert.deepEqual(ids(filterDocuments(docs, 'cover_letter', '')), ['letter-1']);
  assert.equal(filterDocuments(docs, 'all', '').length, 3);
  assert.equal(filterDocuments(docs, 'trash', '').length, 3);
});

test('searches title, address and template, ignoring case and outer spaces', () => {
  assert.deepEqual(ids(filterDocuments(docs, 'all', '  SHOPEE ')), ['cv-1', 'letter-1']);
  assert.deepEqual(ids(filterDocuments(docs, 'resume', 'shopee')), ['cv-1']);
  assert.deepEqual(ids(filterDocuments(docs, 'all', 'swiss')), ['cv-1']);
  assert.deepEqual(ids(filterDocuments(docs, 'all', 'ke-toan')), ['cv-2']);
});

test('counts', () => {
  assert.deepEqual(countDocuments(docs), { all: 3, resume: 2, cover_letter: 1 });
});
