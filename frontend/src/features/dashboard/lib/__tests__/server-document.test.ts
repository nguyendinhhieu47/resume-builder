import assert from 'node:assert/strict';
import test from 'node:test';

import {
  registerSourceResolver,
  userCookie,
  withBrowser,
} from '../../../../lib/workspace/__tests__/browser-env.ts';
import { makeDoc } from './make-doc.ts';

registerSourceResolver();
const repo = await import('../../../../lib/workspace/documents-repo.ts');
const { mirrorServerDocument } = await import('../server-document.ts');
const { sendSharing } = await import('../sharing.ts');

const registered = userCookie({ id: 'u1', username: 'me', name: 'A', email: '', rememberMe: true });

const mineContent = { personalInfo: { fullName: 'Unsent' } } as never;
const unsent = () =>
  makeDoc('d', {
    ownerUsername: 'me',
    title: 'My new title',
    content: mineContent,
    updatedAt: '2026-12-21T00:00:00.000Z',
    localEdit: { serverUpdatedAt: '2026-12-19T00:00:00.000Z' },
  });
/** What the server has: none of the edit, the new sharing state, and no owner name. */
const fromServer = () =>
  makeDoc('d', {
    title: 'Old title',
    content: { personalInfo: { fullName: 'Old' } } as never,
    isPublic: true,
    hasSharePassword: true,
    updatedAt: '2026-12-22T00:00:00.000Z',
  });

function assertEditKept() {
  const [local] = repo.getLocalDocuments();
  const mine = unsent();
  assert.equal(local.title, mine.title);
  assert.deepEqual(local.content, mine.content);
  assert.equal(local.updatedAt, mine.updatedAt);
  assert.deepEqual(local.localEdit, mine.localEdit);
  assert.equal(local.isPublic, true);
  assert.equal(local.hasSharePassword, true);
  assert.equal(local.ownerUsername, 'me');
}

test('reading how a document is shared keeps the unsent edit', async () => {
  await withBrowser(registered, () => {
    repo.saveLocalDocuments([unsent()]);
    const record = mirrorServerDocument(fromServer());
    assertEditKept();
    // The list shows the same record.
    assert.deepEqual(JSON.parse(JSON.stringify(record)), repo.getLocalDocuments()[0]);
  });
});

test('a share change the server took keeps the unsent edit', async () => {
  await withBrowser(registered, async () => {
    repo.saveLocalDocuments([unsent()]);
    await sendSharing(
      { isPublic: true },
      { hasSession: () => true, patch: async () => fromServer(), mirror: mirrorServerDocument },
    );
    assertEditKept();
  });
});

test('without an unsent edit the server is taken as it is', async () => {
  await withBrowser(registered, () => {
    repo.saveLocalDocuments([makeDoc('d', { ownerUsername: 'me', title: 'Stale' })]);
    mirrorServerDocument(fromServer());
    const [local] = repo.getLocalDocuments();
    assert.equal(local.title, 'Old title');
    assert.equal(local.ownerUsername, 'me');
  });
});
