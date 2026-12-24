import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { beforeSessionEnds, endSession } from '../end-session.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const realFetch = globalThis.fetch;
let log: string[];
let remove: Array<() => void>;

beforeEach(() => {
  log = [];
  remove = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    log.push(`${init?.method} ${url}`);
    return new Response('{}');
  }) as typeof fetch;
});
afterEach(() => {
  remove.forEach((fn) => fn());
  globalThis.fetch = realFetch;
});

describe('endSession', () => {
  it('waits for what must still reach the server, then signs out', async () => {
    remove.push(
      beforeSessionEnds(async () => {
        await wait(10);
        log.push('deleted');
      }),
    );
    await endSession();
    assert.deepEqual(log, ['deleted', 'POST /api/auth/logout']);
  });

  it('does not wait longer than the limit', async () => {
    remove.push(beforeSessionEnds(() => new Promise(() => {})));
    await endSession(20);
    assert.deepEqual(log, ['POST /api/auth/logout']);
  });

  it('signs out when a task fails, and still runs the others', async () => {
    remove.push(
      beforeSessionEnds(() => {
        throw new Error('sync');
      }),
      beforeSessionEnds(() => Promise.reject(new Error('async'))),
      beforeSessionEnds(async () => void log.push('other')),
    );
    await endSession();
    assert.deepEqual(log, ['other', 'POST /api/auth/logout']);
  });

  it('forgets a task that was taken off', async () => {
    beforeSessionEnds(async () => void log.push('gone'))();
    await endSession();
    assert.deepEqual(log, ['POST /api/auth/logout']);
  });

  it('does not reject when the server cannot be reached', async () => {
    globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    await endSession();
  });
});
