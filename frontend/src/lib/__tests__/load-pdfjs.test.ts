import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { after, before, it } from 'node:test';

import { loadPdfJs } from '../load-pdfjs.ts';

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

// PDF.js is loaded once per process, so the order of these tests counts.
it('fails while the worker file cannot be reached, with one request for all callers', async () => {
  answer = () => Promise.reject(new TypeError('Failed to fetch'));
  const results = await Promise.allSettled([loadPdfJs(), loadPdfJs()]);
  assert.deepEqual(results.map(({ status }) => status), ['rejected', 'rejected']);
  assert.equal(requests, 1);
});

it('fails on an error page', async () => {
  answer = async () => new Response(null, { status: 404 });
  await assert.rejects(loadPdfJs());
});

it('fails when the connection breaks half-way', async () => {
  answer = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(10));
          controller.error(new TypeError('network error'));
        },
      }),
    );
  await assert.rejects(loadPdfJs());
});

it('works once the file can be reached, with one request for all callers', async () => {
  requests = 0;
  answer = async () => new Response('export const worker = 1;');
  const [first, second] = await Promise.all([loadPdfJs(), loadPdfJs()]);
  assert.equal(first, second);
  assert.equal(await loadPdfJs(), first);
  // PDF.js gets the file itself: starting the worker asks the network for nothing.
  assert.match(first.GlobalWorkerOptions.workerSrc, /^blob:/);
  const worker = resolveObjectURL(first.GlobalWorkerOptions.workerSrc);
  assert.equal(worker?.type, 'text/javascript');
  assert.equal(await worker?.text(), 'export const worker = 1;');
  assert.equal(requests, 1);
});
