import assert from 'node:assert/strict';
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

it('works once the file can be reached, with one request for all callers', async () => {
  requests = 0;
  answer = async () => new Response(null);
  const [first, second] = await Promise.all([loadPdfJs(), loadPdfJs()]);
  assert.equal(first, second);
  assert.equal(await loadPdfJs(), first);
  assert.equal(first.GlobalWorkerOptions.workerSrc, '/pdf.worker.min.mjs');
  assert.equal(requests, 1);
});
