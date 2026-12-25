import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { resolveSourceImports, skipRetryPauses, stubBrowser } from './stub-browser.ts';
import { offline, stubServer } from './stub-server.ts';

resolveSourceImports();
const repo = await import('../applications-repo.ts');
const storage = await import('../storage.ts');
const { noteGuestChoice, settleGuestWork } = await import('../guest-handover.ts');
const { continueAsGuest } = await import('../../auth/ended-session.ts');

const ANN = { id: 'ann', rememberMe: true };
const KEY = storage.WORKSPACE_KEYS.applications;

/** Ann has an application made as a guest, and the answer to its first sending is lost. */
async function setUp(t: TestContext) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  storage.clearAllWorkspaceClientData();
  continueAsGuest();
  const server = stubServer(browser);
  server.signIn(ANN);
  const item = { id: 'a1', company: 'Hoa Sen', position: 'Kế toán', status: 'saved', notes: 'cũ', contacts: [], createdAt: 't', updatedAt: 't' };
  storage.writeScopedJson(KEY, [item]);
  server.loseAnswer = (method) => method === 'POST';
  await repo.loadJobApplications();
  server.loseAnswer = null;
  assert.equal(server.applications.length, 1);
  const load = async () => (await repo.loadJobApplications()).items.map((app) => [app.id, app.notes]);
  return { browser, server, load };
}

test('edited after its answer was lost, it is one application with the edit', async (t) => {
  const { server, load } = await setUp(t);
  await repo.updateJobApplicationItem('a1', { notes: 'mới', salaryRange: '20 triệu' });
  const [{ id }] = server.applications;
  assert.deepEqual(await load(), [[id, 'mới']]);
  assert.deepEqual(await load(), [[id, 'mới']]);
  assert.deepEqual(server.applications.map(({ notes, salaryRange }) => [notes, salaryRange]), [['mới', '20 triệu']]);
});

test('while the edit cannot be sent, the list shows it once', async (t) => {
  const { server, load } = await setUp(t);
  await repo.updateJobApplicationItem('a1', { notes: 'mới' });
  server.before = (method) => (method === 'PATCH' ? { status: 503 } : undefined);
  assert.deepEqual(await load(), [['a1', 'mới']]);
  assert.deepEqual(await load(), [['a1', 'mới']]);
  server.before = null;
  assert.deepEqual(await load(), [[server.applications[0].id, 'mới']]);
  assert.equal(server.applications.length, 1);
});

test('the server has it although its key is forgotten or was a guest’s', async (t) => {
  const first = await setUp(t);
  first.server.forgetKeys();
  await repo.updateJobApplicationItem('a1', { notes: 'mới' });
  assert.deepEqual(await first.load(), [[first.server.applications[0].id, 'mới']]);
  assert.equal(first.server.applications.length, 1);
});

test('gone from the server meanwhile, the edited one is made again', async (t) => {
  const { server, load } = await setUp(t);
  await repo.updateJobApplicationItem('a1', { notes: 'mới' });
  server.before = (method) => (method === 'PATCH' ? { status: 503 } : undefined);
  await load();
  server.before = null;
  server.applications.length = 0;
  await load();
  assert.deepEqual((await load()).map(([, notes]) => notes), ['mới']);
  assert.equal(server.applications.length, 1);
});

test('what is typed while it is being sent is not lost', async (t) => {
  const { server, load } = await setUp(t);
  server.applications.length = 0;
  server.forgetKeys();
  server.before = (method) => {
    if (method !== 'POST') return;
    server.before = null;
    const [stored] = storage.readScopedJson<object[]>(KEY, []);
    storage.writeScopedJson(KEY, [{ ...stored, notes: 'gõ lúc gửi' }]);
  };
  assert.deepEqual(await load(), [[server.applications[0].id, 'gõ lúc gửi']]);
  assert.equal(server.applications[0].notes, 'gõ lúc gửi');
});

test('offline it stays as it is, and a handover keeps what was sent', async (t) => {
  const { browser, server } = await setUp(t);
  const raw = browser.local.getItem(`ezcv_user:ann:${KEY}`)!;
  storage.clearAllWorkspaceClientData();
  // The same as a guest, whose key is not the account's.
  server.signIn({ id: 'guest-0', isAnonymous: true });
  browser.local.setItem(storage.getGuestScope().prefix + KEY, raw);
  server.applications[0].userId = 'guest-0';
  noteGuestChoice(true);
  server.merge('guest-0', 'ann');
  server.forgetKeys();
  server.signIn(ANN);
  settleGuestWork();
  server.before = offline;
  assert.deepEqual((await repo.loadJobApplications()).items.map(({ id }) => id), ['a1']);
  server.before = null;
  assert.deepEqual((await repo.loadJobApplications()).items.map(({ id }) => id), [server.applications[0].id]);
  assert.equal(server.applications.length, 1);
});

test('refused by the server, it is sent as it is now the next time', async (t) => {
  const { browser, server, load } = await setUp(t);
  server.applications.length = 0;
  server.forgetKeys();
  const refused: string[] = [];
  const answer = browser.respond;
  browser.respond = (method, path, body, key) => {
    if (method !== 'POST') return answer(method, path, body, key);
    // The server keeps a refusal under its key.
    if (refused.includes(key!) || (body as { company: string }).company === 'Hoa Sen') {
      refused.push(key!);
      return { status: 400, body: { code: 'VALIDATION' } };
    }
    return answer(method, path, body, key);
  };
  await load();
  await repo.updateJobApplicationItem('a1', { company: 'Hoa Sen Đỏ' });
  await load();
  await load();
  assert.deepEqual(server.applications.map(({ company }) => company), ['Hoa Sen Đỏ']);
});

test('the server writes the same time in another way: it is the same application', async (t) => {
  const { browser, server, load } = await setUp(t);
  server.applications.length = 0;
  server.forgetKeys();
  const [appliedAt, followUpAt] = ['2026-12-25T10:00:00.120Z', '2026-12-26T09:00:00.000Z'];
  const item = { id: 'a2', company: 'Shopee', position: 'Dev', status: 'applied', contacts: [], appliedAt, followUpAt, createdAt: 't', updatedAt: 't' };
  storage.writeScopedJson(KEY, [item]);
  // Go drops the zeros at the end.
  const respond = browser.respond;
  browser.respond = (...request) => {
    const answer = respond(...request);
    for (const app of server.applications) Object.assign(app, { appliedAt: '2026-12-25T10:00:00.12Z', followUpAt: '2026-12-26T09:00:00Z' });
    return answer;
  };
  server.loseAnswer = (method) => method === 'POST';
  await load();
  server.loseAnswer = null;
  server.forgetKeys();
  const before = browser.requests.length;
  assert.equal((await load()).length, 1);
  assert.equal(server.applications.length, 1);
  assert.deepEqual(browser.requests.slice(before).filter((request) => !request.startsWith('GET')), [], 'nor is there an edit to send');
});
