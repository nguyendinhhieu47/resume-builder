import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoredDocumentRecord } from '../types.ts';
import { registerSourceResolver, userCookie, withBrowser, type BrowserEnv } from './browser-env.ts';

registerSourceResolver();
const repo = await import('../documents-repo.ts');
const { ApiError } = await import('../../api-client.ts');
const storage = await import('../storage.ts');
const session = await import('../../auth/ensure-session.ts');

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';

function record(over: Partial<StoredDocumentRecord> = {}): StoredDocumentRecord {
  return {
    id: 'doc-1',
    docType: 'resume',
    title: 'CV',
    slug: 'cv',
    templateId: 't',
    status: 'draft',
    atsScore: null,
    content: { personalInfo: { fullName: 'A' } } as never,
    isPublic: false,
    hasSharePassword: false,
    viewCount: 0,
    downloadCount: 0,
    createdAt: T0,
    updatedAt: T0,
    ...over,
  };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const registered = userCookie({ id: 'u1', username: 'a', name: 'A', email: '', rememberMe: true });

type Call = { url: string; body: Record<string, unknown> };

async function scenario(
  cookie: string,
  respond: (url: string, init?: RequestInit) => Response | Promise<Response>,
  fn: (env: BrowserEnv, calls: Call[]) => Promise<void>
) {
  const prevFetch = globalThis.fetch;
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
    });
    return respond(String(input), init);
  }) as typeof fetch;
  try {
    await withBrowser(cookie, (env) => fn(env, calls));
  } finally {
    globalThis.fetch = prevFetch;
  }
}

const offline = () => {
  throw new TypeError('Failed to fetch');
};

test('a server save says so and returns the server record', async () => {
  await scenario(registered, () => json(200, record({ title: 'New', updatedAt: T1 })), async () => {
    const res = await repo.saveWorkspaceDocument('doc-1', { title: 'New' });
    assert.equal(res.source, 'server');
    assert.equal(res.document?.updatedAt, T1);
    assert.equal(repo.serverUpdatedAtOf(res.document!), T1);
  });
});

test('an unreachable server falls back to the local copy and says so', async () => {
  await scenario(registered, offline, async () => {
    repo.saveLocalDocuments([record()]);
    const res = await repo.saveWorkspaceDocument('doc-1', { title: 'Edited' });
    assert.deepEqual(
      { source: res.source, stored: res.stored, hasSession: res.hasSession, httpStatus: res.httpStatus },
      { source: 'local', stored: true, hasSession: true, httpStatus: null }
    );
    assert.equal(repo.getLocalDocuments()[0].title, 'Edited');
  });
});

test('a 5xx falls back with its status; 401 and 409 still throw', async () => {
  await scenario(registered, () => json(500, {}), async () => {
    repo.saveLocalDocuments([record()]);
    const res = await repo.saveWorkspaceDocument('doc-1', { title: 'Edited' });
    assert.equal(res.source, 'local');
    assert.equal(res.httpStatus, 500);
  });
  for (const status of [400, 401, 403, 404, 409]) {
    await scenario(registered, () => json(status, {}), async () => {
      repo.saveLocalDocuments([record()]);
      await assert.rejects(
        repo.saveWorkspaceDocument('doc-1', { title: 'x' }),
        (err) => err instanceof ApiError && err.status === status
      );
    });
  }
});

test('a full browser storage or a missing record is not reported as stored', async () => {
  await scenario(registered, offline, async ({ localStorage }) => {
    repo.saveLocalDocuments([record()]);
    localStorage.full = true;
    assert.equal((await repo.saveWorkspaceDocument('doc-1', { title: 'x' })).stored, false);
    localStorage.full = false;
    const missing = await repo.saveWorkspaceDocument('nope', { title: 'x' });
    assert.equal(missing.stored, false);
    assert.equal(missing.document, null);
  });
});

test('existing callers of updateWorkspaceDocument get the same record as before', async () => {
  await scenario(registered, offline, async () => {
    repo.saveLocalDocuments([record()]);
    assert.equal((await repo.updateWorkspaceDocument('doc-1', { title: 'Edited' }))?.title, 'Edited');
    assert.equal(await repo.updateWorkspaceDocument('nope', { title: 'x' }), null);
  });
});

test('repeated local fallbacks keep the last server timestamp apart from the local one', async () => {
  await scenario(registered, offline, async () => {
    repo.saveLocalDocuments([record()]);
    await repo.saveWorkspaceDocument('doc-1', { title: 'one' });
    const res = await repo.saveWorkspaceDocument('doc-1', { title: 'two' });
    assert.notEqual(res.document!.updatedAt, T0);
    assert.equal(repo.serverUpdatedAtOf(res.document!), T0);
    // After a reload while still offline the record comes from storage.
    const reloaded = await repo.fetchWorkspaceDocumentById('doc-1');
    assert.equal(repo.serverUpdatedAtOf(reloaded!), T0);
  });
});

test('a document created only in this browser has no server timestamp', async () => {
  await scenario('', offline, async () => {
    const created = await repo.createWorkspaceDocument({
      docType: 'resume',
      title: 'CV',
      content: record().content,
    });
    assert.equal(repo.serverUpdatedAtOf(created), null);
    const res = await repo.saveWorkspaceDocument(created.id, { title: 'x' });
    assert.equal(res.hasSession, false);
    assert.equal(res.stored, true);
    assert.equal(repo.serverUpdatedAtOf(res.document!), null);
  });
});

test('loading the list keeps a newer edit that never reached the server', async () => {
  const listed = [record({ title: 'Server' }), record({ id: 'doc-2', title: 'Newer on server', updatedAt: '2999-01-01T00:00:00.000Z' })];
  let online = false;
  await scenario(registered, () => (online ? json(200, { items: listed }) : offline()), async () => {
    repo.saveLocalDocuments([record(), record({ id: 'doc-2' })]);
    await repo.saveWorkspaceDocument('doc-1', { title: 'Edited offline' });
    await repo.saveWorkspaceDocument('doc-2', { title: 'Older edit' });
    online = true;
    assert.deepEqual((await repo.fetchWorkspaceDocuments()).map((d) => d.title), ['Server', 'Newer on server']);
    assert.deepEqual(repo.getLocalDocuments().map((d) => d.title), ['Edited offline', 'Newer on server']);
  });
});

test('fetchServerDocument never answers from the local copy', async () => {
  await scenario(registered, offline, async () => {
    repo.saveLocalDocuments([record()]);
    await assert.rejects(repo.fetchServerDocument('doc-1'));
  });
});

test('a guest import moves per-document data and drops the timestamp of the old id', async () => {
  const guest = userCookie({ id: 'g1', name: 'Guest', email: '', isAnonymous: true });
  await scenario(
    guest,
    (url) =>
      url.endsWith('/import')
        ? json(200, { items: [record({ id: 'srv-1', updatedAt: T1 })] })
        : json(200, record({ id: 'srv-1', updatedAt: T1 })),
    async (_env, calls) => {
      repo.saveLocalDocuments([record({ id: 'local-1' })]);
      const key = storage.documentScopedKey(storage.WORKSPACE_KEYS.documentTargetJd, 'local-1');
      storage.writeScopedRaw(key, 'jd');
      const res = await repo.saveWorkspaceDocument('local-1', { title: 'x', expectedUpdatedAt: T0 });
      assert.equal(res.documentId, 'srv-1');
      assert.equal(session.resolveMigratedDocumentId('local-1'), 'srv-1');
      const patch = calls.at(-1)!;
      assert.equal(patch.url, '/api/v1/documents/srv-1');
      assert.equal('expectedUpdatedAt' in patch.body, false);
      assert.equal(
        storage.readScopedRaw(storage.documentScopedKey(storage.WORKSPACE_KEYS.documentTargetJd, 'srv-1')),
        'jd'
      );
    }
  );
});
