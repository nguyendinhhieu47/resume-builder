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
const repo = await import('../../../../lib/workspace-store.ts');

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';
const T2 = '2026-12-03T00:00:00.000Z';
/** Not a fixed date: what has been in the trash for 30 days is cleared from the browser. */
const TRASHED_AT = new Date().toISOString();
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
  record(id, name, { updatedAt });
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

test('an unsent edit older than the server copy is opened, also when fetched by link', async () => {
  const server = record('l7', 'Later on server', { updatedAt: T2 });
  await scenario(server, async () => {
    const unsent = record('l7', 'Edited offline', { updatedAt: T1, localEdit: { serverUpdatedAt: T0 } });
    for (const initialDocument of [undefined, page('l7', 'Later on server', T2)]) {
      repo.saveLocalDocuments([unsent]);
      const out = await loadBuilderDocument({ docId: 'l7', initialDocument });
      assert.equal(nameOf(out), 'Edited offline');
      assert.deepEqual([out.baseUpdatedAt, out.unsaved], [T0, true]);
      assert.ok(repo.getLocalDocuments()[0].localEdit, 'opening it does not settle it');
    }
  });
});

test('an edit the server turns out to have is no longer unsent', async () => {
  await scenario(null, async () => {
    repo.saveLocalDocuments([
      record('l8', 'Same', { updatedAt: T1, localEdit: { serverUpdatedAt: T0 } }),
    ]);
    const out = await loadBuilderDocument({ docId: 'l8', initialDocument: page('l8', 'Same', T2) });
    assert.deepEqual([out.baseUpdatedAt, out.unsaved], [T2, false]);
    const [kept] = repo.getLocalDocuments();
    assert.deepEqual([kept.localEdit, kept.updatedAt], [undefined, T2]);
  });
});

test('saves without an answer from the last visit are handed over, only for the same CV', async () => {
  await scenario(null, async () => {
    const draft = { ...page('l9', 'Draft'), draftSavedAt: T1, serverUpdatedAt: T0, unsent: true, pendingWrites: ['fp'] };
    store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, draft);
    const load = (id: string) => loadBuilderDocument({ docId: id, initialDocument: page(id, 'Server') });
    assert.deepEqual((await load('l9')).pendingWrites, ['fp']);
    assert.deepEqual((await load('l10')).pendingWrites ?? [], []);
  });
});

test('opening a CV without the server leaves its edit marked as unsent', async () => {
  await scenario(null, async () => {
    repo.saveLocalDocuments([
      record('l11', 'Offline', { updatedAt: T1, localEdit: { serverUpdatedAt: T0 } }),
    ]);
    await loadBuilderDocument({ docId: 'l11' });
    assert.deepEqual(repo.getLocalDocuments()[0].localEdit, { serverUpdatedAt: T0 });
  });
});

test('without the server the later of this browser\'s two copies is opened', async () => {
  await scenario(null, async () => {
    const draftAt = (draftSavedAt: string) =>
      store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, {
        ...page('l12', 'Draft'),
        draftSavedAt,
        serverUpdatedAt: T0,
        unsent: true,
      });
    repo.saveLocalDocuments([
      record('l12', 'Renamed later', { updatedAt: T1, localEdit: { serverUpdatedAt: T0 } }),
    ]);
    draftAt(T0);
    assert.equal(nameOf(await loadBuilderDocument({ docId: 'l12' })), 'Renamed later');
    store.writeScopedJson(store.WORKSPACE_KEYS.activeDraft, {
      ...store.readScopedJson<object>(store.WORKSPACE_KEYS.activeDraft, {}),
      draftSavedAt: T2,
      serverUpdatedAt: T1,
    });
    const later = await loadBuilderDocument({ docId: 'l12' });
    assert.deepEqual([nameOf(later), later.baseUpdatedAt], ['Draft', T1]);
  });
});

test('a CV opens whatever its content is, as it was stored and with nothing to save', async () => {
  const personalInfo = { fullName: 'An', title: '', email: 'an@gmail' };
  const contents = {
    'unfinished email': { personalInfo, experience: [], education: [], skills: [], projects: [] },
    'only the person': { personalInfo },
    'entries without ids': { personalInfo, experience: [{ company: 'A' }, { company: 'B' }] },
  };
  for (const [name, content] of Object.entries(contents)) {
    const server = record('odd', 'An', { content: content as never, designConfig: { fontSize: 7.5 } as never });
    await scenario(server, async (calls) => {
      for (const initialDocument of [server, undefined]) {
        const out = await loadBuilderDocument({ docId: 'odd', initialDocument });
        assert.equal(out.cv?.content.personalInfo.email, 'an@gmail', name);
        assert.equal(out.cv?.designConfig?.fontSize, 7.5);
        assert.deepEqual([out.unsaved, out.missing, out.baseUpdatedAt], [false, false, T0], name);
        assert.deepEqual(out.cv?.content.skills, []);
      }
      assert.equal(calls.length, 1, 'one read, no write');
      assert.deepEqual(repo.getLocalDocuments()[0].content, content, 'kept as the server has it');
    });
  }
});

test('a content without a person is an empty CV, not the sample', async () => {
  await scenario(record('empty', '', { content: {} as never }), async () => {
    const out = await loadBuilderDocument({ docId: 'empty' });
    assert.deepEqual([nameOf(out), out.cv?.content.experience, out.missing], ['', [], false]);
  });
});

test('a letter is never opened as a CV, whoever says so', async () => {
  const letter = (over = {}) => record('letter', '', { docType: 'cover_letter', content: { sender: {}, paragraphs: [] } as never, ...over });
  const isLetter = async (initialDocument?: StoredDocumentRecord) => {
    const out = await loadBuilderDocument({ docId: 'letter', initialDocument });
    assert.deepEqual([out.isLetter, out.cv, out.unsaved], [true, undefined, false]);
  };
  await scenario(letter(), async () => {
    await isLetter();
    await isLetter(letter());
  });
  await scenario(null, async () => {
    repo.saveLocalDocuments([letter({ docType: undefined, localEdit: { serverUpdatedAt: null } })]);
    await isLetter();
  });
});

test('a server that answers 429 or 500 does not keep the copy of this browser from opening', async () => {
  for (const status of [429, 500, 503]) {
    await scenario(null, async () => {
      globalThis.fetch = (async () => new Response('{}', { status })) as typeof fetch;
      repo.saveLocalDocuments([record('l13', 'Unsent', { updatedAt: T1, localEdit: { serverUpdatedAt: T0 } })]);
      const out = await loadBuilderDocument({ docId: 'l13' });
      assert.deepEqual([nameOf(out), out.unsaved, out.missing], ['Unsent', true, false]);
    });
  }
});

test('a CV in the trash is not opened for editing, wherever it was found', async () => {
  const trashed = record('bin', 'An', { deletedAt: TRASHED_AT });
  const isTrashed = async (initialDocument?: StoredDocumentRecord) => {
    const out = await loadBuilderDocument({ docId: 'bin', initialDocument });
    assert.deepEqual([out.isTrashed, out.cv, out.missing], [true, undefined, false]);
  };
  await scenario(trashed, async () => {
    await isTrashed();
    await isTrashed(trashed);
  });
  await scenario(null, async () => {
    repo.saveLocalDocuments([trashed]);
    await isTrashed();
    repo.saveLocalDocuments([{ ...trashed, localEdit: { serverUpdatedAt: null } }]);
    await isTrashed();
  });
});

test('after it was restored, the edits this browser holds of it are still there', async () => {
  const unsent = record('back', 'Edited here', { updatedAt: T1, deletedAt: TRASHED_AT, localEdit: { serverUpdatedAt: T0 } });
  await scenario(record('back', 'Server', { deletedAt: null }), async () => {
    repo.saveLocalDocuments([unsent]);
    const out = await loadBuilderDocument({ docId: 'back' });
    assert.deepEqual([out.isTrashed, nameOf(out), out.unsaved], [undefined, 'Edited here', true]);
  });
});
