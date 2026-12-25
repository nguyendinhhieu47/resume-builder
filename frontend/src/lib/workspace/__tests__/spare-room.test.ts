import assert from 'node:assert/strict';
import test from 'node:test';

import { limitRoom, resolveSourceImports, stubBrowser } from './stub-browser.ts';

resolveSourceImports();
const { getLocalDocuments, saveLocalDocuments } = await import('../local-documents.ts');
const { getWorkspaceScope } = await import('../storage.ts');

const KEY = 'ezcv_user:ann:ai_chat_history_v1';
const plain = (id: string) => ({ id, role: 'user', text: id.repeat(100) });
const original = { id: 'o', proposals: [{ status: 'applied', undos: [{ before: 'y'.repeat(100) }] }] };
const dismissed = { id: 'd', proposals: [{ status: 'rejected', undos: [{ isUndone: true, before: 'z'.repeat(100) }] }] };
const chats = { a: [plain('p'), original], b: [plain('q'), dismissed] };
const doc = (size: number) => [{ id: 'cv', title: 'x'.repeat(size), localEdit: { serverUpdatedAt: null } }] as never;

test('chats give way to documents: plain messages first, originals last, nothing when that is no use', (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const room = 200;
  const left = (size: number) => {
    browser.local.clear();
    browser.local.setItem(KEY, JSON.stringify(chats));
    const giveRoom = limitRoom(browser.local, room);
    const isStored = saveLocalDocuments(doc(size));
    giveRoom();
    assert.equal(getLocalDocuments(getWorkspaceScope()).length, isStored ? 1 : 0);
    const raw = browser.local.getItem(KEY);
    return [isStored, raw === null ? null : JSON.parse(raw)];
  };
  assert.deepEqual(left(10), [true, chats]);
  assert.deepEqual(left(400), [true, { a: [original] }]);
  assert.deepEqual(left(700), [true, null]);
  assert.deepEqual(left(5000), [false, chats]);
});

test('a chat that was cleared stays marked as such; one that made room leaves no mark', (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const left = (size: number) => {
    browser.local.clear();
    browser.local.setItem(KEY, JSON.stringify({ ...chats, cleared: [] }));
    const giveRoom = limitRoom(browser.local, 200);
    const isStored = saveLocalDocuments(doc(size));
    giveRoom();
    const raw = browser.local.getItem(KEY);
    return [isStored, raw === null ? null : JSON.parse(raw)];
  };
  assert.deepEqual(left(400), [true, { a: [original], cleared: [] }]);
  assert.deepEqual(left(700), [true, { cleared: [] }]);
  // A document is worth more than a mark.
  const sizes = Array.from({ length: 80 }, (_, i) => 700 + i * 5);
  assert.ok(sizes.some((size) => left(size)[0] && left(size)[1] === null));
});

test('chats do not give way to what the server has, nor to an edit that is stored already', (t) => {
  const browser = stubBrowser(t);
  browser.signIn({ id: 'ann', rememberMe: true });
  const edit = { id: 'mine', title: 'sửa', content: { a: 1 }, localEdit: { serverUpdatedAt: 'T0' } };
  const old = [edit, { id: 'cv', title: 'cũ' }] as never;
  saveLocalDocuments(old);
  browser.local.setItem(KEY, JSON.stringify(chats));
  limitRoom(browser.local, 50);
  assert.equal(saveLocalDocuments([edit, { id: 'cv', title: 'x'.repeat(300) }] as never), false);
  assert.deepEqual(getLocalDocuments(getWorkspaceScope()), old);
  assert.deepEqual(JSON.parse(browser.local.getItem(KEY)!), chats);
  assert.equal(saveLocalDocuments([{ ...edit, title: 'x'.repeat(300) }] as never), true);
  assert.deepEqual(JSON.parse(browser.local.getItem(KEY)!), { a: [original] });
});
