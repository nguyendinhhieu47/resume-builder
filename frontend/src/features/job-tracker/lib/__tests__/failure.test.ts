import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import { failureOf } from '../failure.ts';

const api = (status: number, code = 'X') => new ApiError(status, code, '');

describe('failureOf', () => {
  it('calls only a request that got no answer a connection failure', () => {
    assert.equal(failureOf(new TypeError('Failed to fetch')), 'offline');
    assert.equal(failureOf(new DOMException('', 'AbortError')), 'offline');
    for (const error of [api(400), api(500), api(503), new Error('?'), null]) {
      assert.notEqual(failureOf(error), 'offline');
    }
  });

  it('knows an application that is gone from a document that is', () => {
    assert.equal(failureOf(api(404, 'NOT_FOUND')), 'gone');
    assert.equal(failureOf(api(404, 'DOCUMENT_NOT_FOUND')), 'refused');
  });

  it('tells the other answers of the server apart', () => {
    assert.equal(failureOf(api(403, 'GUEST_QUOTA_EXCEEDED')), 'quota');
    assert.equal(failureOf(api(401)), 'signedOut');
    assert.equal(failureOf(api(400, 'VALIDATION_ERROR')), 'refused');
    assert.equal(failureOf(api(500, 'DB_APPLICATION_ERROR')), 'fault');
    for (const status of [429, 502, 503, 504]) assert.equal(failureOf(api(status)), 'busy');
  });
});
