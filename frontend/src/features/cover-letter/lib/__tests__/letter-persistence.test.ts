import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { createLetterSaver, nextPersistStep, type SavedRecord } from '../letter-persistence.ts';

test('nextPersistStep: an untouched letter is not saved', () => {
  assert.equal(nextPersistStep({ documentId: undefined, creating: false, dirty: false }), 'none');
  assert.equal(nextPersistStep({ documentId: 'a', creating: false, dirty: false }), 'none');
});

test('nextPersistStep: the first edit creates the document, later ones update it', () => {
  assert.equal(nextPersistStep({ documentId: undefined, creating: false, dirty: true }), 'create');
  assert.equal(nextPersistStep({ documentId: 'a', creating: false, dirty: true }), 'update');
});

test('nextPersistStep: edits wait while the document is being created', () => {
  assert.equal(nextPersistStep({ documentId: undefined, creating: true, dirty: true }), 'none');
  assert.equal(nextPersistStep({ documentId: 'a', creating: false, dirty: true }), 'update');
});

interface Call {
  kind: 'create' | 'update';
  id?: string;
  text: string;
  keepalive: boolean;
  resolve: (record: SavedRecord | null) => void;
  reject: (error: unknown) => void;
}

const GONE = new Error('gone');
const LOCAL: SavedRecord = { id: 'doc-1', updatedAt: '' };
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

function setup(t: { after: (fn: () => void) => void }, documentId?: string) {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const calls: Call[] = [];
  const statuses: string[] = [];
  const saved: Array<{ id: string; isLatest: boolean }> = [];
  const request = (kind: Call['kind'], text: string, keepalive: boolean, id?: string) =>
    new Promise<SavedRecord | null>((resolve, reject) =>
      calls.push({ kind, id, text, keepalive, resolve, reject }),
    );
  const saver = createLetterSaver<string>({
    documentId,
    delayMs: 500,
    create: (text) => request('create', text, false) as Promise<SavedRecord>,
    update: (id, text, { keepalive }) => request('update', text, keepalive, id),
    isGone: (error) => error === GONE,
    isLocal: (saved) => saved === LOCAL,
    onStatus: (status) => statuses.push(status),
    onSaved: (record, { isLatest }) => saved.push({ id: record.id, isLatest }),
  });
  return { saver, calls, statuses, saved };
}
const record = (id: string): SavedRecord => ({ id, updatedAt: '2026-12-25T00:00:00.000Z' });

test('fast typing while the document is created makes one document and saves the rest after it', async (t) => {
  const { saver, calls, statuses, saved } = setup(t);
  saver.edit('a');
  saver.edit('ab');
  mock.timers.tick(0);
  assert.deepEqual(calls.map((c) => [c.kind, c.text]), [['create', 'ab']]);

  saver.edit('abc');
  mock.timers.tick(5000);
  saver.edit('abcd');
  mock.timers.tick(5000);
  assert.equal(calls.length, 1);

  calls[0].resolve(record('doc-1'));
  await settle();
  assert.deepEqual(calls.slice(1).map((c) => [c.kind, c.id, c.text]), [['update', 'doc-1', 'abcd']]);
  assert.equal(statuses.at(-1), 'saving');

  calls[1].resolve(record('doc-1'));
  await settle();
  assert.deepEqual(saved, [{ id: 'doc-1', isLatest: false }, { id: 'doc-1', isLatest: true }]);
  assert.equal(statuses.at(-1), 'saved');
  assert.equal(saver.hasUnsaved(), false);
});

test('updates are debounced and never overlap, so an older text cannot land last', async (t) => {
  const { saver, calls } = setup(t, 'doc-1');
  saver.edit('a');
  mock.timers.tick(499);
  assert.equal(calls.length, 0);
  saver.edit('ab');
  mock.timers.tick(500);
  assert.deepEqual(calls.map((c) => c.text), ['ab']);
  saver.edit('abc');
  mock.timers.tick(500);
  assert.equal(calls.length, 1);
  calls[0].resolve(record('doc-1'));
  await settle();
  assert.deepEqual(calls.map((c) => c.text), ['ab', 'abc']);
});

test('a failed save keeps the text, says so until a save succeeds, and can be retried', async (t) => {
  const { saver, calls, statuses } = setup(t, 'doc-1');
  saver.edit('a');
  mock.timers.tick(500);
  calls[0].reject(new Error('403'));
  await settle();
  assert.equal(statuses.at(-1), 'error');
  assert.equal(saver.hasUnsaved(), true);

  saver.edit('ab');
  assert.equal(statuses.at(-1), 'error');

  saver.retry();
  assert.equal(statuses.at(-1), 'saving');
  assert.equal(calls[1].text, 'ab');
  calls[1].resolve(record('doc-1'));
  await settle();
  assert.equal(statuses.at(-1), 'saved');
  mock.timers.tick(5000);
  assert.equal(calls.length, 2);
});

test('an update that stored nothing is a failure', async (t) => {
  const { saver, calls, statuses } = setup(t, 'doc-1');
  saver.edit('a');
  mock.timers.tick(500);
  calls[0].resolve(null);
  await settle();
  assert.equal(statuses.at(-1), 'error');
  assert.equal(saver.hasUnsaved(), true);
});

test('a failed create is not repeated by itself, and the next try still creates', async (t) => {
  const { saver, calls } = setup(t);
  saver.edit('a');
  mock.timers.tick(0);
  calls[0].reject(new Error('quota'));
  await settle();
  mock.timers.tick(60000);
  assert.equal(calls.length, 1);
  saver.edit('ab');
  mock.timers.tick(500);
  assert.deepEqual(calls.map((c) => [c.kind, c.text]), [['create', 'a'], ['create', 'ab']]);
});

test('a document that no longer exists is created again with the text', async (t) => {
  const { saver, calls, saved, statuses } = setup(t, 'doc-1');
  saver.edit('a');
  mock.timers.tick(500);
  calls[0].reject(GONE);
  await settle();
  assert.deepEqual([calls[1].kind, calls[1].text], ['create', 'a']);
  calls[1].resolve(record('doc-2'));
  await settle();
  assert.deepEqual(saved, [{ id: 'doc-2', isLatest: true }]);
  assert.equal(statuses.includes('error'), false);
});

test('flush saves at once, with keepalive when the page is going away', async (t) => {
  const { saver, calls } = setup(t, 'doc-1');
  saver.flush({ keepalive: true });
  assert.equal(calls.length, 0);
  saver.edit('a');
  saver.flush({ keepalive: true });
  assert.deepEqual(calls.map((c) => [c.text, c.keepalive]), [['a', true]]);
  mock.timers.tick(5000);
  assert.equal(calls.length, 1);
});

test('a letter that only this device has is sent again later, one the server has is not', async (t) => {
  const { saver, calls, statuses } = setup(t, 'doc-1');
  saver.saveAgain();
  assert.equal(calls.length, 0);
  saver.edit('a');
  mock.timers.tick(500);
  calls[0].resolve(LOCAL);
  await settle();
  assert.equal(statuses.at(-1), 'local');
  mock.timers.tick(30_000);
  assert.deepEqual(calls.map((c) => c.text), ['a', 'a']);
  calls[1].resolve(LOCAL);
  await settle();
  saver.saveAgain();
  calls[2].resolve(record('doc-1'));
  await settle();
  assert.deepEqual(statuses, ['saving', 'saving', 'local', 'local', 'saved']);
  saver.saveAgain();
  mock.timers.tick(60_000);
  assert.equal(calls.length, 3);
});

test('nothing is saved or reported after stop', async (t) => {
  const { saver, calls, statuses, saved } = setup(t, 'doc-1');
  saver.edit('a');
  mock.timers.tick(500);
  saver.edit('ab');
  saver.stop();
  const before = statuses.length;
  calls[0].resolve(record('doc-1'));
  await settle();
  mock.timers.tick(5000);
  saver.edit('abc');
  saver.retry();
  assert.equal(calls.length, 1);
  assert.equal(statuses.length, before);
  assert.deepEqual(saved, []);
});

test('a save that hangs counts as one that did not arrive, until it does', async (t) => {
  const { saver, calls } = setup(t, 'doc-1');
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  saver.edit('a');
  mock.timers.tick(500);
  assert.equal(calls.length, 1);
  mock.timers.tick(1500);
  assert.equal(saver.isUnreached(), false);
  saver.edit('ab');
  mock.timers.tick(1000);
  assert.equal(saver.isUnreached(), true);
  calls[0].resolve(record('doc-1'));
  await settle();
  assert.equal(saver.isUnreached(), false);
});
