import assert from 'node:assert/strict';
import test from 'node:test';

import { createGuestSummaryLoader } from '../guest-summary.ts';

const data = { documentsCount: 1, applicationsCount: 0 };
const rejection = (status: number) => Object.assign(new Error('nope'), { status });

function setup(results: (Error | typeof data | 'hang')[], timeoutMs = 1000) {
  const calls: string[] = [];
  const load = createGuestSummaryLoader({
    timeoutMs,
    refresh: async () => {
      calls.push('refresh');
    },
    fetchSummary: async () => {
      calls.push('summary');
      const next = results.shift()!;
      if (next === 'hang') return new Promise<never>(() => {});
      if (next instanceof Error) throw next;
      return next;
    },
  });
  return { calls, load };
}

test('a good session needs one call', async () => {
  const { calls, load } = setup([data]);
  assert.deepEqual(await load(), data);
  assert.deepEqual(calls, ['summary']);
});

test('an expired access token is refreshed once, then asked again', async () => {
  const { calls, load } = setup([rejection(401), data]);
  assert.deepEqual(await load(), data);
  assert.deepEqual(calls, ['summary', 'refresh', 'summary']);
});

test('still refused, another failure or too slow is "failed"', async () => {
  assert.equal(await setup([rejection(401), rejection(401)]).load(), 'failed');
  const server = setup([rejection(500)]);
  assert.equal(await server.load(), 'failed');
  assert.deepEqual(server.calls, ['summary']);
  assert.equal(await setup(['hang'], 10).load(), 'failed');
});

test('calls made while one is running share it; later ones ask again', async () => {
  const { calls, load } = setup([rejection(401), data, data]);
  await Promise.all([load(), load()]);
  assert.deepEqual(calls, ['summary', 'refresh', 'summary']);
  await load();
  assert.equal(calls.length, 4);
});
