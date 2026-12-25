import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import { resolveSourceImports, skipRetryPauses, stubBrowser } from './stub-browser.ts';
import { offline, stubServer } from './stub-server.ts';

resolveSourceImports();
const repo = await import('../../workspace-store.ts');
const { clearAllWorkspaceClientData } = await import('../storage.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');
const { duplicateWorkspaceDocument, renameWorkspaceDocument, restoreWorkspaceDocument, softDeleteWorkspaceDocument } =
  await import('../document-actions.ts');

const GUEST = { id: 'guest-0', isAnonymous: true };
const make = (title: string) => repo.createWorkspaceDocument({ docType: 'resume', title, content: {} as never });

beforeEach(() => {
  continueAsGuest();
  clearAllWorkspaceClientData();
});

function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  return { browser, server: stubServer(browser) };
}

test('a change of a document that is only here says whether the server has it now', async (t) => {
  const { server } = setUp(t);
  server.before = offline;
  const doc = await make('Trên tàu');
  await softDeleteWorkspaceDocument(doc.id);
  server.signIn(GUEST);
  assert.deepEqual(await restoreWorkspaceDocument(doc.id), { id: doc.id, isSent: false });
  assert.deepEqual(await renameWorkspaceDocument(doc.id, 'Tên mới'), { id: doc.id, isSent: false });
  for (const status of [503, 429]) {
    server.before = () => ({ status, body: {} });
    assert.deepEqual(await renameWorkspaceDocument(doc.id, 'Tên mới'), { id: doc.id, isSent: false }, String(status));
  }
  server.before = null;
  const sent = await renameWorkspaceDocument(doc.id, 'Tên cuối');
  assert.equal(sent.isSent, true);
  assert.equal(server.docs.get(sent.id)?.title, 'Tên cuối');
  assert.deepEqual(await renameWorkspaceDocument(sent.id, 'Lần nữa'), sent);
});

test('a new name that did not reach the server with its document is on this device only', async (t) => {
  const { server } = setUp(t);
  server.signIn(GUEST);
  server.loseAnswer = (method) => method === 'POST';
  const doc = await make('Tên cũ');
  server.loseAnswer = null;
  server.before = (method) => (method === 'PATCH' ? { status: 503 } : undefined);
  const { id, isSent } = await renameWorkspaceDocument(doc.id, 'Tên mới');
  assert.deepEqual([server.docs.get(id)?.title, isSent], ['Tên cũ', false]);
});

test('a sixth CV of a guest is restored on this device only', async (t) => {
  const { server } = setUp(t);
  server.before = offline;
  const sixth = await make('CV 6');
  await softDeleteWorkspaceDocument(sixth.id);
  server.before = null;
  server.signIn(GUEST);
  for (let count = 1; count <= 5; count++) await make(`CV ${count}`);
  assert.deepEqual(await restoreWorkspaceDocument(sixth.id), { id: sixth.id, isSent: false });
});

test('a copy made without a session is only here', async (t) => {
  const { server } = setUp(t);
  server.before = offline;
  const doc = await make('Khách');
  assert.ok((await duplicateWorkspaceDocument(doc.id)).localEdit?.create);
});
