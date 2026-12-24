import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '../../../../contracts/cover-letter.contract.ts';
import { resolveSourceImports, stubBrowser, type StubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { createLetterRequests, saveProblemOf } = await import('../letter-requests.ts');
const { createLetterSaver } = await import('../letter-persistence.ts');
const { readLetterDraft, writeLetterDraft } = await import('../letter-draft-store.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');

const ANN = { id: 'ann', username: 'ann', rememberMe: true };
const letterWith = (greeting: string) =>
  ({
    id: 'doc-1',
    title: 'Thư',
    updatedAt: '2026-12-25T00:00:00.000Z',
    content: { sender: { fullName: 'Ann' }, greeting, paragraphs: [] },
  }) as unknown as CoverLetterDetail;

/** The real requests and saver, as the hook wires them. */
function editor(documentId: string | undefined) {
  const owner = createWorkOwner();
  const requests = createLetterRequests(owner);
  const statuses: string[] = [];
  const saver = createLetterSaver<CoverLetterDetail>({
    documentId,
    ...requests,
    delayMs: 0,
    onStatus: (status, error) => statuses.push(status === 'error' ? saveProblemOf(error, owner) : status),
    onSaved: () => {},
  });
  const edit = async (greeting: string) => {
    const letter = letterWith(greeting);
    writeLetterDraft(owner.scope(), letter, documentId, { pending: true });
    saver.edit(letter);
    await wait();
  };
  return { owner, saver, statuses, edit };
}
const wait = () => new Promise((resolve) => setTimeout(resolve, 40));

/** Documents by owner; `expire` makes the running session and its refresh token worthless. */
function server(browser: StubBrowser) {
  const docs = new Map<string, { owner: string; greeting: string }>();
  let user: string | null = null;
  let count = 0;
  const as = (next: Parameters<StubBrowser['signIn']>[0]) => {
    browser.signIn(next);
    user = next?.id ?? null;
  };
  browser.respond = (method, path, body) => {
    if (path === '/api/auth/refresh') {
      browser.signIn(null);
      return { status: 401, body: { code: 'REFRESH_EXPIRED' } };
    }
    if (path === '/api/auth/guest') {
      as({ id: `guest-${++count}`, isAnonymous: true });
      return { status: 201, body: { user: { id: user } } };
    }
    if (!user) return { status: 401, body: { code: 'UNAUTHORIZED' } };
    const greeting = (body.content as { greeting?: string } | undefined)?.greeting ?? '';
    const answer = (id: string) => ({ ...body, id, updatedAt: '2026-12-25T01:00:00.000Z' });
    if (path === '/api/v1/documents/import') {
      const items = (body.items as { content: { greeting: string } }[]).map((item) => {
        const id = `import-${++count}`;
        docs.set(id, { owner: user!, greeting: item.content.greeting });
        return { ...item, id };
      });
      return { status: 201, body: { items } };
    }
    if (method === 'POST') {
      const id = `new-${++count}`;
      docs.set(id, { owner: user, greeting });
      return { status: 201, body: answer(id) };
    }
    const id = path.split('/').pop()!;
    const doc = docs.get(id);
    if (doc?.owner !== user) return { status: 404, body: { code: 'NOT_FOUND' } };
    doc.greeting = greeting;
    return { status: 200, body: answer(id) };
  };
  return { docs, as, expire: () => (user = null) };
}

test('after a 401 a signed-in letter is not sent anywhere, and its author finds the text', async (t) => {
  const browser = stubBrowser(t);
  const { docs, as, expire } = server(browser);
  as(ANN);
  docs.set('doc-1', { owner: 'ann', greeting: 'cũ' });
  const { saver, statuses, edit } = editor('doc-1');

  expire();
  await edit('một');
  assert.equal(statuses.at(-1), 'signed-out');
  const after401 = browser.requests.length;

  await edit('hai');
  saver.retry();
  await wait();
  // Something else on the page or in another tab started a guest session.
  as({ id: 'guest-9', isAnonymous: true });
  await edit('ba');
  saver.flush({ keepalive: true });
  await wait();
  assert.deepEqual(browser.requests.slice(after401), []);
  assert.deepEqual(browser.requests.filter((request) => /guest|POST .*documents/.test(request)), []);
  assert.equal(statuses.at(-1), 'signed-out');
  assert.equal(docs.size, 1);
  assert.equal([...Array(browser.local.length).keys()].some((i) => browser.local.key(i)?.startsWith('ezcv_guest:')), false);

  // The same person again, without "remember me" this time.
  as({ ...ANN, rememberMe: false });
  assert.equal(readLetterDraft(createWorkOwner().scope(), 'doc-1')?.content.greeting, 'ba');
  saver.retry();
  await wait();
  assert.equal(statuses.at(-1), 'saved');
  assert.deepEqual([...docs], [['doc-1', { owner: 'ann', greeting: 'ba' }]]);
});

test('a new letter of a signed-in person waits for them too', async (t) => {
  const browser = stubBrowser(t);
  const { docs, as, expire } = server(browser);
  as(ANN);
  const { statuses, edit } = editor(undefined);
  expire();
  await edit('một');
  await edit('hai');
  assert.equal(statuses.at(-1), 'signed-out');
  assert.equal(docs.size, 0);
  assert.equal(browser.requests.includes('POST /api/auth/guest'), false);
  assert.equal(browser.requests.filter((request) => request === 'POST /api/v1/documents').length, 1);
});

test('a 404 after another account signed in does not mean the letter was deleted', async (t) => {
  const browser = stubBrowser(t);
  const { docs, as } = server(browser);
  as(ANN);
  docs.set('doc-1', { owner: 'ann', greeting: 'cũ' });
  const { statuses, edit } = editor('doc-1');
  const { respond } = browser;
  browser.respond = (...request) => {
    as({ id: 'bob' });
    return respond(...request);
  };
  await edit('một');
  await edit('hai');
  assert.equal(statuses.at(-1), 'other-account');
  assert.deepEqual(browser.requests, ['PATCH /api/v1/documents/doc-1']);
});

test('a letter deleted elsewhere is still created again for its own author', async (t) => {
  const browser = stubBrowser(t);
  const { docs, as } = server(browser);
  as(ANN);
  const { statuses, edit } = editor('doc-1');
  await edit('một');
  assert.equal(statuses.at(-1), 'saved');
  assert.deepEqual([...docs.values()], [{ owner: 'ann', greeting: 'một' }]);
});

test('a guest whose session ran out goes on as a new guest, with one copy of the letter', async (t) => {
  for (const hasMirror of [true, false]) {
    const browser = stubBrowser(t);
    const { docs, as, expire } = server(browser);
    as({ id: 'guest-0', isAnonymous: true });
    docs.set('doc-1', { owner: 'guest-0', greeting: 'cũ' });
    const { statuses, edit } = editor('doc-1');
    browser.local.setItem('ezcv_local_migrated_v1', 'guest-0');
    if (hasMirror) browser.local.setItem('ezcv_guest:documents_v1', JSON.stringify([letterWith('cũ')]));

    expire();
    await edit('một');
    await edit('hai');
    assert.equal(statuses.at(-1), 'saved');
    assert.equal(statuses.some((status) => status === 'signed-out' || status === 'failed'), false);
    const mine = [...docs.values()].filter((doc) => doc.owner !== 'guest-0');
    assert.equal(mine.length, 1);
    assert.equal(mine[0].greeting, 'hai');
  }
});

test('a guest\'s letter is not sent into an account that signed in', async (t) => {
  const browser = stubBrowser(t);
  const { as } = server(browser);
  as({ id: 'guest-0', isAnonymous: true });
  const { statuses, edit } = editor(undefined);
  as(ANN);
  await edit('một');
  assert.equal(statuses.at(-1), 'other-account');
  assert.deepEqual(browser.requests, []);
});
