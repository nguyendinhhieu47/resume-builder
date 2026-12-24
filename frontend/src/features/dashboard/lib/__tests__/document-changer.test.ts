import assert from 'node:assert/strict';
import test from 'node:test';

import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';
import type { StoredChange } from '../action-result.ts';
import { createDocumentChanger, type ChangeSteps } from '../document-changer.ts';
import { makeDoc } from './make-doc.ts';

const signedOut = { status: 401 };
const outage = { status: 503, code: 'AUTH_UNAVAILABLE' };

/** A changer over a small store. `calls` has what was called, in order. */
function setUp(steps: Partial<ChangeSteps<StoredChange>> = {}) {
  const calls: string[] = [];
  const busy: string[][] = [];
  let stored: StoredDocumentRecord[] = [makeDoc('a'), makeDoc('b')];
  const change = createDocumentChanger<StoredChange>({
    ensureSession: async () => void calls.push('session'),
    resolveId: (id) => id,
    send: async (id, { type }) => {
      calls.push(`${type} ${id}`);
      stored = stored.filter((doc) => doc.id !== id);
    },
    load: async () => {
      calls.push('load');
      return stored;
    },
    onBusyChange: (ids) => busy.push([...ids]),
    ...steps,
  });
  return { calls, busy, change };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

test('session first, then the change, then what is stored', async () => {
  const { calls, change } = setUp();
  const result = await change('a', { type: 'trash' });
  assert.deepEqual(calls, ['session', 'trash a', 'load']);
  assert.equal(result.status, 'done');
});

test('sends the id the server knows, read after the session is there', async () => {
  let isMigrated = false;
  const { calls, change } = setUp({
    ensureSession: async () => void (isMigrated = true),
    resolveId: (id) => (isMigrated && id === 'a' ? 'server-a' : id),
  });
  const result = await change('a', { type: 'trash' });
  assert.deepEqual(calls, ['trash server-a', 'load']);
  assert.equal(result.status === 'done' && result.id, 'server-a');
});

test('a refused change has failed with its reason, and the list is read again', async () => {
  const refusal = { status: 403, code: 'GUEST_QUOTA_EXCEEDED' };
  const { calls, change } = setUp({ send: () => Promise.reject(refusal) });
  assert.deepEqual(await change('a', { type: 'duplicate' }), { status: 'failed', error: refusal });
  assert.deepEqual(calls, ['session', 'load']);
});

test('the refusal is the reason also when reading the list fails after it', async () => {
  const refusal = { status: 403, code: 'GUEST_QUOTA_EXCEEDED' };
  const { change } = setUp({ send: () => Promise.reject(refusal), load: () => Promise.reject(outage) });
  assert.deepEqual(await change('a', { type: 'duplicate' }), { status: 'failed', error: refusal });
});

test('without a session nothing is sent', async () => {
  const { calls, change } = setUp({ ensureSession: () => Promise.reject(outage) });
  assert.deepEqual(await change('a', { type: 'trash' }), { status: 'failed', error: outage });
  assert.deepEqual(calls, []);
});

test('a session that is over is told apart, whichever step finds out', async () => {
  for (const step of ['ensureSession', 'send', 'load'] as const) {
    const { change } = setUp({ [step]: () => Promise.reject(signedOut) });
    assert.deepEqual(await change('a', { type: 'trash' }), { status: 'signed-out' }, step);
  }
});

test('a document is changed once at a time; others are not held up', async () => {
  const gate = deferred();
  const { calls, change } = setUp({
    ensureSession: () => gate.promise,
  });
  const first = change('a', { type: 'trash' });
  assert.deepEqual(await change('a', { type: 'rename', title: 'x' }), { status: 'busy' });
  const other = change('b', { type: 'trash' });
  gate.resolve();
  assert.equal((await first).status, 'done');
  assert.equal((await other).status, 'done');
  assert.deepEqual(calls.filter((call) => call !== 'load'), ['trash a', 'trash b']);
});

test('busy under its old and its new id until the end, then free', async () => {
  const gate = deferred();
  const { busy, change } = setUp({
    resolveId: (id) => (id === 'old' ? 'new' : id),
    send: () => gate.promise,
  });
  const first = change('old', { type: 'trash' });
  await new Promise((done) => setTimeout(done));
  assert.deepEqual(await change('new', { type: 'trash' }), { status: 'busy' });
  gate.resolve();
  await first;
  assert.deepEqual(busy, [['old'], ['old', 'new'], []]);
  assert.notEqual((await change('new', { type: 'trash' })).status, 'busy');
});

test('free again after a failure', async () => {
  const { busy, change } = setUp({ send: () => Promise.reject(outage) });
  await change('a', { type: 'trash' });
  assert.deepEqual(busy.at(-1), []);
  assert.equal((await change('a', { type: 'trash' })).status, 'failed');
});

test('tells whether the server has it, also when it was sent with the list', async () => {
  const isSentOf = async (steps: Partial<ChangeSteps<StoredChange>>) => {
    const result = await setUp(steps).change('a', { type: 'rename', title: 'x' });
    return result.status === 'done' && result.isSent;
  };
  assert.equal(await isSentOf({}), true);
  assert.equal(await isSentOf({ send: async () => ({ id: 'a', isSent: true }) }), true);
  assert.equal(await isSentOf({ send: async () => ({ id: 'a', isSent: false }) }), false);
  let isMoved = false;
  const moves: Partial<ChangeSteps<StoredChange>> = {
    send: async () => ({ id: 'a', isSent: false }),
    load: async () => ((isMoved = true), []),
    resolveId: (id) => (isMoved ? `server-${id}` : id),
  };
  assert.equal(await isSentOf(moves), true);
});
