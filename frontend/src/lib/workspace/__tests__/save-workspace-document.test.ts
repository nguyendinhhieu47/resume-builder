import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoredDocumentRecord } from '../types.ts';
import { registerSourceResolver, userCookie, withBrowser, type BrowserEnv } from './browser-env.ts';

registerSourceResolver();
const repo = await import('../../workspace-store.ts');
const { ApiError } = await import('../../api-client.ts');
const storage = await import('../storage.ts');
const session = await import('../../auth/ensure-session.ts');
const moves = await import('../document-moves.ts');

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';
/** Not a fixed date: what has been in the trash for 30 days is cleared from the browser. */
const TRASHED_AT = new Date().toISOString();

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

const T2 = '2999-01-01T00:00:00.000Z';
const contentOf = (name: string) => ({ personalInfo: { fullName: name } }) as never;
const nameOf = (d?: StoredDocumentRecord | null) =>
  (d?.content as unknown as { personalInfo: { fullName: string } } | undefined)?.personalInfo.fullName;
const local = () => repo.getLocalDocuments();

test('loading the list keeps every edit that never reached the server, also an older one', async () => {
  const listed = [
    record({ content: contentOf('Server') }),
    record({ id: 'doc-2', content: contentOf('Later on server'), viewCount: 7, updatedAt: T2 }),
  ];
  let online = false;
  await scenario(registered, () => (online ? json(200, { items: listed }) : offline()), async () => {
    repo.saveLocalDocuments([record(), record({ id: 'doc-2' })]);
    await repo.saveWorkspaceDocument('doc-1', { content: contentOf('Edited offline') });
    await repo.saveWorkspaceDocument('doc-2', { content: contentOf('Older edit') });
    online = true;
    const shown = await repo.fetchWorkspaceDocuments();
    assert.deepEqual(shown.map(nameOf), ['Edited offline', 'Older edit'], 'the list shows them too');
    assert.deepEqual(local().map(nameOf), ['Edited offline', 'Older edit']);
    assert.deepEqual(local().map(repo.serverUpdatedAtOf), [T0, T0], 'still based on what was edited');
    assert.equal(local()[1].viewCount, 7, 'what the user cannot edit follows the server');
  });
});

test('a rename on the dashboard keeps an unsent edit of the same CV', async () => {
  let online = false;
  const respond = (_url: string, init?: RequestInit) => {
    if (!online) return offline();
    const patch = JSON.parse(String(init?.body)) as { title: string };
    return json(200, record({ title: patch.title, content: contentOf('Server'), updatedAt: T1 }));
  };
  await scenario(registered, respond, async () => {
    repo.saveLocalDocuments([record()]);
    await repo.saveWorkspaceDocument('doc-1', { title: 'CV', content: contentOf('Edited offline') });
    online = true;
    const renamed = await repo.saveWorkspaceDocument('doc-1', { title: 'Renamed' });
    assert.equal(renamed.document?.title, 'Renamed');
    assert.deepEqual([local()[0].title, nameOf(local()[0])], ['Renamed', 'Edited offline']);
    assert.equal(repo.serverUpdatedAtOf(local()[0]), T0);
  });
});

test('a rename reaches the unsent draft too and never makes the older copy the newer one', async () => {
  const key = storage.WORKSPACE_KEYS.activeDraft;
  type Draft = { title: string; draftSavedAt: string; unsent?: boolean };
  const draft = () => storage.readScopedJson<Draft | null>(key, null)!;
  const EARLY = '2026-12-01T10:00:00.000Z';
  const LATE = '2026-12-01T11:00:00.000Z';
  for (const online of [true, false]) {
    const respond = () => (online ? json(200, record({ title: 'Renamed', updatedAt: T1 })) : offline());
    for (const [draftSavedAt, edited] of [[LATE, EARLY], [EARLY, LATE]]) {
      await scenario(registered, respond, async () => {
        repo.saveLocalDocuments([record({ updatedAt: edited, localEdit: { serverUpdatedAt: T0 } })]);
        storage.writeScopedJson(key, { ...record(), draftSavedAt, unsent: true });
        await repo.saveWorkspaceDocument('doc-1', { title: 'Renamed' });
        assert.deepEqual([draft().title, local()[0].title], ['Renamed', 'Renamed']);
        const draftIsNewer = Date.parse(draft().draftSavedAt) >= Date.parse(local()[0].updatedAt);
        assert.equal(draftIsNewer, draftSavedAt === LATE);
      });
    }
  }
  await scenario(registered, () => json(200, record({ title: 'Renamed' })), async () => {
    repo.saveLocalDocuments([record()]);
    for (const other of [{ id: 'other', unsent: true }, { id: 'doc-1', unsent: false }]) {
      storage.writeScopedJson(key, { ...record(other), ...other, title: 'Own', draftSavedAt: LATE });
      await repo.saveWorkspaceDocument('doc-1', { title: 'Renamed' });
      assert.equal(draft().title, 'Own');
    }
  });
});

test('fetching a document gives the server\'s copy and keeps its unsent edit until it is sent', async () => {
  let online = false;
  const server = () => json(200, record({ content: contentOf('Server'), updatedAt: T1 }));
  await scenario(registered, () => (online ? server() : offline()), async () => {
    repo.saveLocalDocuments([record()]);
    await repo.saveWorkspaceDocument('doc-1', { content: contentOf('Edited offline') });
    online = true;
    assert.equal(nameOf(await repo.fetchWorkspaceDocumentById('doc-1')), 'Server');
    assert.equal(nameOf(local()[0]), 'Edited offline');
    assert.equal(repo.serverUpdatedAtOf(local()[0]), T0);
    await repo.saveWorkspaceDocument('doc-1', { content: contentOf('Server') });
    assert.equal(local()[0].localEdit, undefined);
    assert.equal(nameOf(local()[0]), 'Server');
  });
});

test('a refused save of content keeps a copy per document; a refused rename does not', async () => {
  for (const status of [400, 401, 403, 404, 409]) {
    await scenario(registered, () => json(status, {}), async () => {
      repo.saveLocalDocuments([record()]);
      await assert.rejects(repo.saveWorkspaceDocument('doc-1', { title: 'Refused' }));
      assert.deepEqual(local(), [record()]);
      await assert.rejects(
        repo.saveWorkspaceDocument('doc-1', { content: contentOf('Mine'), expectedUpdatedAt: T0 })
      );
      assert.deepEqual([nameOf(local()[0]), repo.serverUpdatedAtOf(local()[0])], ['Mine', T0]);
    });
  }
});

test('a save refused after the workspace was cleared writes nothing back', async () => {
  const guest = userCookie({ id: 'g9', name: 'G', email: '', isAnonymous: true });
  const signOut: Array<[string, (env: BrowserEnv) => void]> = [
    [registered, () => storage.clearAllWorkspaceClientData()],
    [guest, () => storage.clearGuestWorkspaceClientData()],
  ];
  for (const status of [401, 500]) {
    for (const [cookie, leave] of signOut) {
      let env: BrowserEnv | null = null;
      const respond = (url: string) => {
        if (url.endsWith('/import')) return json(500, {});
        leave(env!);
        return json(status, {});
      };
      await scenario(cookie, respond, async (e) => {
        env = e;
        repo.saveLocalDocuments([record()]);
        await repo.saveWorkspaceDocument('doc-1', { content: contentOf('Mine') }).then(
          (res) => assert.equal(res.stored, false),
          () => undefined
        );
        assert.equal(local().some((d) => nameOf(d) === 'Mine'), false);
      });
    }
  }
});

test('a save refused after the session ended stays with its author, not with whoever is next', async () => {
  let env: BrowserEnv | null = null;
  const respond = () => {
    env!.setCookie('');
    return json(500, {});
  };
  await scenario(registered, respond, async (e) => {
    env = e;
    repo.saveLocalDocuments([record()]);
    const res = await repo.saveWorkspaceDocument('doc-1', { content: contentOf('Mine') });
    assert.equal(res.stored, true);
    assert.deepEqual(local(), []);
    env.setCookie(registered);
    assert.deepEqual(local().map(nameOf), ['Mine']);
  });
});

test('an older save that is refused late does not replace what a newer one stored', async () => {
  const answers: Array<(r: Response) => void> = [];
  await scenario(registered, () => new Promise<Response>((r) => answers.push(r)), async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    repo.saveLocalDocuments([record()]);
    const older = repo.saveWorkspaceDocument('doc-1', { content: contentOf('one'), expectedUpdatedAt: T0 });
    await tick();
    const newer = repo.saveWorkspaceDocument('doc-1', { content: contentOf('two'), expectedUpdatedAt: T0 }, { keepalive: true });
    await tick();
    answers[1](json(200, record({ content: contentOf('two'), updatedAt: T1 })));
    await newer;
    answers[0](json(409, {}));
    await assert.rejects(older);
    assert.equal(nameOf(local()[0]), 'two');
    assert.equal(local()[0].localEdit, undefined);
  });
});

test('an older save that succeeds late keeps the newer edit that could not be sent', async () => {
  const answers: Array<(r: Response) => void> = [];
  await scenario(registered, () => new Promise<Response>((r) => answers.push(r)), async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    repo.saveLocalDocuments([record()]);
    const older = repo.saveWorkspaceDocument('doc-1', { title: 'T one', content: contentOf('one'), expectedUpdatedAt: T0 });
    await tick();
    const newer = repo.saveWorkspaceDocument('doc-1', { title: 'T two', content: contentOf('two'), expectedUpdatedAt: T0 }, { keepalive: true });
    await tick();
    answers[1](json(409, {}));
    await assert.rejects(newer);
    answers[0](json(200, record({ title: 'T one', content: contentOf('one'), updatedAt: T1 })));
    await older;
    assert.deepEqual([local()[0].title, nameOf(local()[0])], ['T two', 'two']);
    assert.ok(local()[0].localEdit);
  });
});

test('a save refused after the user took the other version does not bring the edit back', async () => {
  let answer: ((r: Response) => void) | undefined;
  await scenario(registered, () => new Promise<Response>((r) => (answer = r)), async () => {
    repo.saveLocalDocuments([record()]);
    const running = repo.saveWorkspaceDocument('doc-1', { content: contentOf('Given up'), expectedUpdatedAt: T0 });
    await new Promise((r) => setImmediate(r));
    repo.refreshLocalDocument(record({ viewCount: 1 }));
    repo.upsertLocalDocument(record({ content: contentOf('Taken'), updatedAt: T1 }));
    answer!(json(409, {}));
    await assert.rejects(running);
    assert.deepEqual([nameOf(local()[0]), local()[0].localEdit], ['Taken', undefined]);
  });
});

test('two tabs: an unsent edit is based on what it was edited from, not on the list', async () => {
  await scenario(registered, offline, async () => {
    // The other tab saved T1 and refreshed the shared list; this tab still edits the T0 copy.
    repo.saveLocalDocuments([record({ content: contentOf('Other tab'), updatedAt: T1 })]);
    const res = await repo.saveWorkspaceDocument('doc-1', {
      content: contentOf('This tab'),
      expectedUpdatedAt: T0,
    });
    assert.equal(repo.serverUpdatedAtOf(res.document!), T0);
    assert.equal(repo.serverUpdatedAtOf(local()[0]), T0);
  });
});

test('a save that must compare but knows no version is refused by the server, never forced', async () => {
  let online = true;
  await scenario(registered, () => (online ? json(409, {}) : offline()), async (_env, calls) => {
    repo.saveLocalDocuments([record({ updatedAt: T1 })]);
    const change = { content: contentOf('Mine'), expectedUpdatedAt: null };
    await assert.rejects(repo.saveWorkspaceDocument('doc-1', change));
    assert.equal(calls[0].body.expectedUpdatedAt, '1970-01-01T00:00:00.000Z');
    online = false;
    await repo.saveWorkspaceDocument('doc-1', change);
    assert.equal(repo.serverUpdatedAtOf(local()[0]), null, 'the list does not say what was edited');
  });
});

test('a CV that is not in the list gets its own local copy when the server is unreachable', async () => {
  await scenario(registered, offline, async () => {
    const res = await repo.saveWorkspaceDocument('linked', {
      title: 'Shared link',
      templateId: 't2',
      content: contentOf('Mine'),
      expectedUpdatedAt: T0,
    });
    assert.equal(res.stored, true);
    const [kept] = local();
    assert.deepEqual(
      [kept.id, kept.title, kept.templateId, kept.docType, nameOf(kept), repo.serverUpdatedAtOf(kept)],
      ['linked', 'Shared link', 't2', 'resume', 'Mine', T0]
    );
  });
});

test('fetchServerDocument never answers from the local copy', async () => {
  await scenario(registered, offline, async () => {
    repo.saveLocalDocuments([record()]);
    await assert.rejects(repo.fetchServerDocument('doc-1'));
  });
});

const guestCookie = userCookie({ id: 'g1', name: 'Guest', email: '', isAnonymous: true });
const importing = (_url: string, init?: RequestInit) =>
  init?.method === 'POST'
    ? json(201, record({ id: 'srv-1', updatedAt: T1 }))
    : json(200, record({ id: 'srv-1', updatedAt: T2 }));
const jdKey = (id: string) => storage.documentScopedKey(storage.WORKSPACE_KEYS.documentTargetJd, id);

test('a guest import moves per-document data and compares with the imported copy', async () => {
  for (const expectedUpdatedAt of [T0, null]) {
    await scenario(guestCookie, importing, async (_env, calls) => {
      repo.saveLocalDocuments([record({ id: 'local-1' })]);
      storage.writeScopedRaw(jdKey('local-1'), 'jd');
      const res = await repo.saveWorkspaceDocument('local-1', { title: 'x', expectedUpdatedAt });
      assert.equal(res.documentId, 'srv-1');
      assert.equal(moves.resolveMigratedDocumentId('local-1'), 'srv-1');
      const patch = calls.at(-1)!;
      assert.equal(patch.url, '/api/v1/documents/srv-1');
      assert.equal(patch.body.expectedUpdatedAt, T1);
      assert.equal(storage.readScopedRaw(jdKey('srv-1')), 'jd');
      storage.clearGuestWorkspaceClientData();
    });
  }
});

test('a caller that does not check versions is not made to after an import', async () => {
  await scenario(guestCookie, importing, async (_env, calls) => {
    repo.saveLocalDocuments([record({ id: 'local-2' })]);
    await repo.saveWorkspaceDocument('local-2', { title: 'x' });
    assert.equal('expectedUpdatedAt' in calls.at(-1)!.body, false);
    storage.clearGuestWorkspaceClientData();
  });
});

test('an import outside a save tells the open editor once everything is in place', async () => {
  await scenario(guestCookie, importing, async () => {
    repo.saveLocalDocuments([record({ id: 'local-3' })]);
    storage.writeScopedRaw(jdKey('local-3'), 'jd');
    const heard: unknown[] = [];
    const stop = moves.subscribeDocumentMoves((list) => {
      heard.push(list, storage.readScopedRaw(jdKey('srv-1')), local().map((d) => d.id));
    });
    await session.ensureSession();
    stop();
    assert.deepEqual(heard, [[{ id: 'local-3', to: 'srv-1', updatedAt: T1 }], 'jd', ['srv-1']]);
    assert.equal((await repo.fetchWorkspaceDocumentById('local-3'))?.id, 'srv-1');
  });
});

test('a document that is only here and in the trash keeps an edit, and is not sent from there', async () => {
  const server = () => json(201, record({ id: 'srv' }));
  await scenario(registered, server, async (_env, calls) => {
    repo.saveLocalDocuments([
      record({ deletedAt: TRASHED_AT, localEdit: { serverUpdatedAt: null, create: { key: 'k' } } }),
    ]);
    const content = { personalInfo: { fullName: 'B' } } as never;
    const result = await repo.saveWorkspaceDocument('doc-1', { content });
    assert.deepEqual([result.source, result.stored, result.documentId], ['local', true, 'doc-1']);
    assert.equal(result.document?.deletedAt, TRASHED_AT);
    assert.deepEqual(calls, []);
    assert.deepEqual(repo.getLocalDocuments()[0].content, content);
  });
});
