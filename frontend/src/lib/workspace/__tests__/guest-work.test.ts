import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { resolveSourceImports, stubBrowser } from './stub-browser.ts';

resolveSourceImports();
const storage = await import('../storage.ts');
const { SEED_APPLICATIONS } = await import('../seed-data.ts');
const { countGuestWork } = await import('../guest-work.ts');
const { noteGuestChoice, settleGuestWork } = await import('../guest-handover.ts');
const { getLocalDocuments } = await import('../local-documents.ts');

const { activeDraft, applications, coverLetterDraft, documents, documentTargetJd } = storage.WORKSPACE_KEYS;
const put = (key: string, value: unknown) => storage.writeScopedJson(key, value);
const doc = (id: string, over = {}) => ({ id, docType: 'resume', title: id, slug: id, templateId: 't', ownerUsername: 'guest', content: {}, ...over });
const app = (id: string, over = {}) => ({ id, company: id, contacts: [], createdAt: 'x', updatedAt: 'x', ...over });
const nothing = { cvs: 0, letters: 0, applications: 0, other: false };

beforeEach((t) => {
  stubBrowser(t as never);
  storage.clearAllWorkspaceClientData();
});

test('a browser nobody worked in has nothing, the samples do not count', () => {
  assert.deepEqual(countGuestWork(null), nothing);
  put(applications, SEED_APPLICATIONS);
  put(storage.WORKSPACE_KEYS.aiSettings, { provider: 'x' });
  put(activeDraft, { id: 'mau', content: {}, unsent: false });
  assert.deepEqual(countGuestWork(null), nothing);
});

test('without a session it is what this browser holds, and that is what moves', (t) => {
  const browser = stubBrowser(t);
  put(documents, [doc('a'), doc('b', { userId: 'guest-1', ownerUsername: 'guest-1' }), doc('c', { docType: 'cover_letter' }), doc('d', { deletedAt: 'x' })]);
  put(activeDraft, { id: 'mau', title: 'Nháp', content: {}, unsent: true, serverUpdatedAt: null });
  put(`${coverLetterDraft}:new:n1`, { id: 'n1', content: { sender: {} } });
  put(`${coverLetterDraft}:new:n2`, { id: 'n2', content: { sender: {} }, pending: false });
  put(applications, [...SEED_APPLICATIONS, app('x'), app('y', { userId: 'guest-1' })]);
  assert.deepEqual(countGuestWork(null), { cvs: 3, letters: 2, applications: 2, other: true });

  noteGuestChoice(true);
  browser.signIn({ id: 'ann', rememberMe: true });
  settleGuestWork();
  assert.deepEqual(getLocalDocuments().map((item) => item.id).sort(), ['a', 'b', 'c', 'd']);
  assert.ok(getLocalDocuments().every((item) => !item.userId && item.localEdit?.create));
  const moved = storage.readScopedJson<Array<{ id: string; userId?: string }>>(applications, []);
  assert.deepEqual(moved.map((item) => [item.id, item.userId]), [['x', undefined], ['y', undefined]]);
});

test('with a session the server counts what it has, this browser the rest', () => {
  const server = { id: 'guest-1', documents: [{ docType: 'resume', slug: 's1' }, { docType: 'cover_letter', slug: 's2' }] as never, applications: 1 };
  put(documents, [
    doc('s1', { userId: 'guest-1' }),
    doc('mới', { localEdit: { serverUpdatedAt: null, create: { key: 'k' } } }),
    // The server has it: only the answer was lost.
    doc('mất', { docType: 'cover_letter', slug: 's2', localEdit: { serverUpdatedAt: null, create: { key: 'k2' } } }),
  ]);
  put(activeDraft, { id: 's1', content: {}, unsent: true, serverUpdatedAt: 'T0' });
  put(applications, [app('y', { userId: 'guest-1' }), app('x')]);
  assert.deepEqual(countGuestWork(server), { cvs: 2, letters: 1, applications: 2, other: false });
});

test('a job description alone is something, though it has no count', () => {
  storage.writeScopedRaw(`${documentTargetJd}:unsaved`, 'Kế toán');
  assert.deepEqual(countGuestWork(null), { ...nothing, other: true });
});
