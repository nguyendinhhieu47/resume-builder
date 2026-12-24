import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveSaveStatus, nextRetryDelay, resolveSaveOutcome } from '../save-outcome.ts';

const event = { savedOnServer: false, hasSession: true, httpStatus: null, stored: true };
const view = (over: Partial<Parameters<typeof resolveSaveOutcome>[0]>) => {
  const o = resolveSaveOutcome({ ...event, ...over });
  return [o.status, o.errorKind, o.autoRetry, o.conflict];
};

test('a server save is saved', () => {
  assert.deepEqual(view({ savedOnServer: true }), ['saved', null, false, false]);
});

test('an unreachable or failing server with a local copy is local and retried', () => {
  for (const httpStatus of [null, 500, 502, 503, 504, 408, 429]) {
    assert.deepEqual(view({ httpStatus }), ['local', null, true, false], String(httpStatus));
  }
});

test('without any session the local copy is all there is, so it is saved', () => {
  assert.deepEqual(view({ hasSession: false }), ['saved', null, false, false]);
});

test('401 asks for a new session and does not retry by itself', () => {
  assert.deepEqual(view({ httpStatus: 401 }), ['error', 'session', false, false]);
});

test('a refused save is an error and does not retry by itself', () => {
  for (const httpStatus of [400, 403, 404, 413, 422]) {
    assert.deepEqual(view({ httpStatus }), ['error', 'other', false, false], String(httpStatus));
  }
});

test('no copy anywhere is an error that is retried', () => {
  assert.deepEqual(view({ stored: false }), ['error', 'other', true, false]);
  assert.deepEqual(view({ stored: false, httpStatus: 503 }), ['error', 'other', true, false]);
  assert.deepEqual(view({ stored: false, hasSession: false }), ['error', 'other', true, false]);
});

test('409 goes to the conflict banner and is not an error', () => {
  assert.deepEqual(view({ httpStatus: 409 }), ['local', null, false, true]);
});

test('the shown status follows the edit on screen, not the last request', () => {
  const local = resolveSaveOutcome(event);
  assert.equal(deriveSaveStatus({ dirty: false, busy: false, settled: null }), 'saved');
  assert.equal(deriveSaveStatus({ dirty: true, busy: false, settled: null }), 'saving');
  assert.equal(deriveSaveStatus({ dirty: true, busy: false, settled: local }), 'local');
  assert.equal(deriveSaveStatus({ dirty: true, busy: true, settled: local }), 'saving');
});

test('the retry delay doubles from 15 s up to 2 min', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 50].map(nextRetryDelay), [15e3, 30e3, 60e3, 120e3, 120e3, 120e3]);
});
