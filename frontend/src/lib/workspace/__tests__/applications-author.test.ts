import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { resolveSourceImports, skipRetryPauses, stubBrowser } from './stub-browser.ts';
import { offline, stubServer } from './stub-server.ts';

resolveSourceImports();
const repo = await import('../applications-repo.ts');
const storage = await import('../storage.ts');
const { createWorkOwner } = await import('../work-owner.ts');
const { noteGuestChoice, settleGuestWork } = await import('../guest-handover.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');

const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const input = { company: 'Shopee', position: 'Dev', status: 'saved' as const };

/** Ann's tracker, open with one application of hers on the server. */
async function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  storage.clearAllWorkspaceClientData();
  continueAsGuest();
  const server = stubServer(browser);
  server.signIn(ANN);
  const owner = createWorkOwner();
  const item = await repo.createJobApplication(input, owner);
  await repo.loadJobApplications(owner);
  const written = () => browser.requests.filter((request) => !request.startsWith('GET')).length;
  const ownedBy = (user: typeof ANN) => {
    server.signIn(user);
    return repo.getLocalApplications().map(({ company }) => company);
  };
  return { browser, server, owner, item, written, ownedBy };
}

const changed = { status: 401, code: 'SESSION_CHANGED' };

test("an open tracker sends nothing of its author's as somebody else, and keeps the card", async (t) => {
  const { server, owner, item, written, ownedBy } = await setUp(t);
  server.signIn(BOB);
  const before = written();
  await assert.rejects(repo.updateJobApplicationItem(item.id, { notes: 'riêng của Ann' }, owner), changed);
  await assert.rejects(repo.createJobApplication({ ...input, company: 'Tiki' }, owner), changed);
  assert.equal(written(), before);
  assert.deepEqual(ownedBy(BOB), []);
  assert.deepEqual(ownedBy(ANN), ['Shopee']);
  // Ann is back: the same press works.
  assert.equal((await repo.updateJobApplicationItem(item.id, { notes: 'riêng của Ann' }, owner))?.notes, 'riêng của Ann');
});

test("somebody else's 404 does not drop the card", async (t) => {
  const { server, owner, item, ownedBy } = await setUp(t);
  server.before = (method) => {
    // They sign in while the request is on its way.
    if (method === 'PATCH') server.signIn(BOB);
  };
  await assert.rejects(repo.updateJobApplicationItem(item.id, { notes: 'x' }, owner), changed);
  assert.deepEqual(ownedBy(ANN), ['Shopee']);
  // One from the server that has the application is what it says.
  server.before = null;
  server.applications.length = 0;
  await assert.rejects(repo.updateJobApplicationItem(item.id, { notes: 'x' }, owner), { status: 404 });
  assert.deepEqual(ownedBy(ANN), []);
});

test('a delete made while somebody else is here waits for its author', async (t) => {
  for (const next of [BOB, null]) {
    const { server, owner, item, written } = await setUp(t);
    server.signIn(next);
    const before = written();
    await repo.deleteJobApplicationItem(item.id, owner);
    assert.equal(written(), before);
    if (next) {
      await repo.loadJobApplications();
      assert.equal(written(), before);
    }
    server.signIn(ANN);
    assert.deepEqual((await repo.loadJobApplications()).items, []);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.deepEqual(server.applications, []);
  }
});

test('a held delete stays with its author', async (t) => {
  const { server, owner, item } = await setUp(t);
  server.signIn(BOB);
  assert.equal(repo.holdApplicationDelete(item.id, owner), true);
  await repo.loadJobApplications();
  assert.equal(repo.releaseApplicationDelete(item.id, owner), true);
  assert.equal(server.applications.length, 1);
});

test("a guest's tracker after a sign-in in another tab: kept goes on in the account, not kept nowhere", async (t) => {
  for (const kept of [true, false]) {
    const { browser, server } = await setUp(t);
    server.applications.length = 0;
    storage.clearAllWorkspaceClientData();
    server.signIn({ id: 'guest-0', isAnonymous: true });
    const owner = createWorkOwner();
    const item = await repo.createJobApplication(input, owner);
    noteGuestChoice(kept);
    if (kept) server.merge('guest-0', 'ann');
    else server.applications.length = 0;
    server.signIn(ANN);
    settleGuestWork();
    const change = repo.updateJobApplicationItem(item.id, { notes: 'sau' }, owner);
    if (kept) assert.equal((await change)?.notes, 'sau');
    else {
      await assert.rejects(change, changed);
      const keys = Array.from({ length: browser.local.length }, (_, index) => browser.local.key(index)!);
      assert.deepEqual(keys.filter((key) => /applications/.test(key)), []);
    }
  }
});

test('what a signed-out account made is listed before anybody signs in, and is not a guest’s', async (t) => {
  const { server, owner } = await setUp(t);
  server.before = offline;
  server.signIn(null);
  await assert.rejects(repo.createJobApplication(input, owner), { status: 401 });
  assert.equal(storage.getGuestScope().storage?.getItem('ezcv_guest:applications_v1'), null);
  assert.deepEqual((await repo.loadJobApplications()).items.map(({ company }) => company), ['Shopee']);
});
