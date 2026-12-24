import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';
import {
  registerSourceResolver,
  userCookie,
  withBrowser,
} from '../../../../lib/workspace/__tests__/browser-env.ts';

registerSourceResolver();
const { loadBuilderDocument } = await import('../load-document.ts');
const { rememberServerVersion } = await import('../document-sync.ts');
const store = await import('../../../../lib/workspace/storage.ts');
const repo = await import('../../../../lib/workspace/documents-repo.ts');

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';
const T2 = '2026-12-03T00:00:00.000Z';
const session = userCookie({ id: 'u1', name: 'A', email: '', rememberMe: true });

function record(id: string, name: string, over: Partial<StoredDocumentRecord> = {}): StoredDocumentRecord {
  return {
    id,
    docType: 'resume',
    title: 'CV',
    slug: 'cv',
    templateId: 't',
    status: 'draft',
    atsScore: 0,
    content: { personalInfo: { fullName: name } } as never,
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    createdAt: T0,
    updatedAt: T0,
    ...over,
  };
}
const page = (id: string, name: string, updatedAt = T0) =>
  ({ ...record(id, name), updatedAt }) as unknown as CvDetail;
const nameOf = (r: { cv?: CvDetail }) => r.cv?.content.personalInfo.fullName;

async function scenario(server: StoredDocumentRecord | null, fn: (calls: string[]) => Promise<void>) {
  const prevFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return server
      ? new Response(JSON.stringify(server), { status: 200 })
      : new Response('{}', { status: 404 });
  }) as typeof fetch;
  try {
    await withBrowser(session, () => fn(calls));
  } finally {
    globalThis.fetch = prevFetch;
  }
}

test('the copy the page fetched is used without another request', async () => {
  await scenario(null, async (calls) => {
    const out = await loadBuilderDocument({ docId: 'l1', initialDocument: page('l1', 'Page') });
    assert.equal(nameOf(out), 'Page');
    assert.deepEqual([out.baseUpdatedAt, out.unsaved, out.missing], [T0, false, false]);
    assert.deepEqual(calls, []);
  });
});

test('a page copy older than our last save (browser Back) is fetched again', async () => {
  rememberServerVersion('l2', T1);
  await scenario(record('l2', 'Saved', { updatedAt: T1 }), async (calls) => {
    const out = await loadBuilderDocument({ docId: 'l2', initialDocument: page('l2', 'Old') });
    assert.equal(nameOf(out), 'Saved');
    assert.equal(out.baseUpdatedAt, T1);
    assert.equal(calls.length, 1);
  });
});

test('edits kept on this device come back even after another CV took over the draft', async () => {
  await scenario(null, async () => {
    repo.saveLocalDocuments([
      record('l3', 'Edited offline', { updatedAt: T2, localEdit: { serverUpdatedAt: T0 } }),
    ]);
    store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, { ...page('other', 'Other'), draftSavedAt: T2 });
    const out = await loadBuilderDocument({ docId: 'l3', initialDocument: page('l3', 'Server') });
    assert.equal(nameOf(out), 'Edited offline');
    assert.deepEqual([out.baseUpdatedAt, out.unsaved], [T0, true]);

    const changed = await loadBuilderDocument({ docId: 'l3', initialDocument: page('l3', 'Elsewhere', T1) });
    assert.equal(nameOf(changed), 'Edited offline');
    assert.equal(changed.baseUpdatedAt, T0, 'the server must refuse this save so the user is asked');
  });
});

test('an unreachable server gives the local copy with the last server timestamp', async () => {
  await scenario(null, async () => {
    repo.saveLocalDocuments([
      record('l4', 'Local', { updatedAt: T2, localEdit: { serverUpdatedAt: T1 } }),
    ]);
    const out = await loadBuilderDocument({ docId: 'l4' });
    assert.equal(nameOf(out), 'Local');
    assert.deepEqual([out.baseUpdatedAt, out.unsaved, out.missing], [T1, true, false]);
  });
});

test('a draft that is the only copy is opened; without any copy the document is missing', async () => {
  await scenario(null, async () => {
    const draft = { ...page('l5', 'Draft'), draftSavedAt: T2, serverUpdatedAt: T1 };
    store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, draft);
    const out = await loadBuilderDocument({ docId: 'l5' });
    assert.equal(nameOf(out), 'Draft');
    assert.deepEqual([out.baseUpdatedAt, out.unsaved, out.missing], [T1, true, false]);

    const missing = await loadBuilderDocument({ docId: 'l6' });
    assert.deepEqual([missing.cv, missing.missing, missing.unsaved], [undefined, true, false]);
  });
});

test('without an id the draft is opened', async () => {
  await scenario(null, async () => {
    store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, page('x', 'Draft'));
    const out = await loadBuilderDocument({});
    assert.equal(nameOf(out), 'Draft');
    assert.equal(out.unsaved, false);
  });
});
