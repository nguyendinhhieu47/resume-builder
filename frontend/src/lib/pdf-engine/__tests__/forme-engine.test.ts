import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, it } from 'node:test';

import { getFormeEngine } from '../forme-client.ts';

// The real `init` of the engine: it is the one that remembers a failure for ever.
const wasm = readFileSync(
  new URL('../../../../node_modules/@formepdf/core/pkg-web/forme_bg.wasm', import.meta.url),
);
const headers = { 'Content-Type': 'application/wasm' };

const realFetch = globalThis.fetch;
let requests = 0;
let answer: () => Promise<Response>;

before(() => {
  globalThis.fetch = () => {
    requests += 1;
    return answer();
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

// One engine per process, so the order of these tests counts.
it('fails while the file cannot be reached', async () => {
  answer = () => Promise.reject(new TypeError('Failed to fetch'));
  await assert.rejects(getFormeEngine());
});

it('fails on an error page', async () => {
  answer = async () => new Response('Not found', { status: 404, headers });
  await assert.rejects(getFormeEngine());
});

it('fails when the connection breaks half-way', async () => {
  answer = async () => new Response(wasm.subarray(0, 100_000), { headers });
  await assert.rejects(getFormeEngine());
});

it('shares a failed attempt between callers', async () => {
  requests = 0;
  answer = () => Promise.reject(new TypeError('Failed to fetch'));
  const results = await Promise.allSettled([getFormeEngine(), getFormeEngine()]);
  assert.deepEqual(results.map(({ status }) => status), ['rejected', 'rejected']);
  assert.equal(requests, 1);
});

it('works once the file can be reached, with one request for all callers', async () => {
  requests = 0;
  answer = async () => new Response(wasm, { headers });
  const [first, second] = await Promise.all([getFormeEngine(), getFormeEngine()]);
  assert.equal(first, second);
  assert.equal(await getFormeEngine(), first);
  assert.equal(requests, 1);
});
