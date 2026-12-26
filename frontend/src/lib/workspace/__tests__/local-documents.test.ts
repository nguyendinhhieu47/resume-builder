import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveSourceImports, stubBrowser } from './stub-browser.ts';

resolveSourceImports();
const { getLocalDocuments } = await import('../local-documents.ts');
const { endGuest } = await import('../guest-identity.ts');

const LEGACY = 'ezcv_documents_v1';

test('the documents of an old version stay where they are until they are stored anew', (t) => {
  const { local } = stubBrowser(t);
  local.setItem(LEGACY, JSON.stringify([{ id: 'cũ', ownerUsername: 'guest' }, { id: 'ann', ownerUsername: 'ann' }]));
  local.setItem('ezcv_guest:documents_v1', JSON.stringify([{ id: 'mới' }]));
  const setItem = local.setItem.bind(local);
  local.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  const ids = () => getLocalDocuments().map(({ id }) => id);
  assert.deepEqual(ids(), ['mới', 'cũ']);
  assert.ok(local.getItem(LEGACY));
  local.setItem = setItem;
  assert.deepEqual(ids(), ['mới', 'cũ']);
  assert.equal(local.getItem(LEGACY), null);
  assert.deepEqual(ids(), ['mới', 'cũ']);
});

test('the documents of an old version are the first guest’s, not the next one’s', (t) => {
  const { local } = stubBrowser(t);
  local.setItem(LEGACY, JSON.stringify([{ id: 'cũ', ownerUsername: 'guest' }]));
  endGuest(1);
  assert.deepEqual(getLocalDocuments(), []);
  assert.ok(local.getItem(LEGACY), 'whoever they were kept for still gets them');
});

test('the trash of this browser keeps a document for 30 days', (t) => {
  const { local } = stubBrowser(t);
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const docs = [
    { id: 'in use', updatedAt: daysAgo(400) },
    { id: 'recent', deletedAt: daysAgo(29) },
    { id: 'old', deletedAt: daysAgo(31) },
    { id: 'no date', deletedAt: 'x' },
  ];
  local.setItem('ezcv_guest:documents_v1', JSON.stringify(docs));
  assert.deepEqual(getLocalDocuments().map(({ id }) => id), ['in use', 'recent', 'no date']);
});
