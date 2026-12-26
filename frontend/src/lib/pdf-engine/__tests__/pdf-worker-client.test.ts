import assert from 'node:assert/strict';
import { after, before, beforeEach, it } from 'node:test';

import type { WorkerAnswer, WorkerRequest } from '../pdf.worker.ts';
import { drawPdf, warmPdfWorker } from '../pdf-worker-client.ts';
import type { PdfJob } from '../render-job.ts';

/** Starts at once and answers when a test says so. */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: WorkerAnswer }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  drawing: string[] = [];
  isTerminated = false;

  constructor() {
    FakeWorker.all.push(this);
    queueMicrotask(() => this.onmessage?.({ data: { kind: 'ready' } }));
  }
  postMessage(request: WorkerRequest) {
    if (request.kind === 'draw') this.drawing.push(request.job.doc.name as string);
  }
  terminate() {
    this.isTerminated = true;
  }
  finish() {
    this.onmessage?.({ data: { kind: 'drawn', result: { pdf: new TextEncoder().encode(this.drawing.at(-1)) } } });
  }
}

const job = (name: string): PdfJob => ({ doc: { name }, origin: '', hasLayout: false });
const settle = () => new Promise((resolve) => setImmediate(resolve));
const nameOf = async (result: ReturnType<typeof drawPdf>) => new TextDecoder().decode((await result).pdf);
const worker = () => FakeWorker.all.at(-1)!;

const real = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
before(() => {
  Object.defineProperty(globalThis, 'Worker', { value: FakeWorker, configurable: true, writable: true });
});
after(() => {
  if (real) Object.defineProperty(globalThis, 'Worker', real);
  else Reflect.deleteProperty(globalThis, 'Worker');
});
beforeEach(settle);

it('starts a new worker when the first one died before it had anything to draw', async () => {
  warmPdfWorker('', []);
  await settle();
  const dead = worker();
  dead.onerror?.({ message: 'out of memory' });
  const drawn = drawPdf(job('later'));
  await settle();
  assert.notEqual(worker(), dead);
  worker().finish();
  assert.equal(await nameOf(drawn), 'later');
});

it('draws one document at a time and skips those that changed while they waited', async () => {
  const change = new AbortController();
  const first = drawPdf(job('first'));
  const stale = drawPdf(job('stale'), change.signal);
  const latest = drawPdf(job('latest'));
  await settle();
  assert.equal(worker().drawing.at(-1), 'first');

  change.abort();
  worker().finish();
  assert.equal(await nameOf(first), 'first');
  await assert.rejects(stale, { name: 'AbortError' });
  await settle();
  worker().finish();
  assert.equal(await nameOf(latest), 'latest');
  assert.deepEqual(worker().drawing.slice(-2), ['first', 'latest']);
});

it('finishes a document that is being drawn when it changes', async () => {
  const change = new AbortController();
  const drawn = drawPdf(job('typed'), change.signal);
  await settle();
  change.abort();
  worker().finish();
  assert.equal(await nameOf(drawn), 'typed');
});

it('keeps the worker after an ordinary failure', async () => {
  const before = worker();
  const failed = drawPdf(job('no font'));
  await settle();
  worker().onmessage?.({ data: { kind: 'failed', message: 'Failed to load font', isBroken: false } });
  await assert.rejects(failed, /Failed to load font/);
  assert.equal(worker(), before);
  assert.equal(before.isTerminated, false);
});

it('starts a new worker after the engine or the worker itself broke', async () => {
  for (const breakIt of [
    (w: FakeWorker) => w.onmessage?.({ data: { kind: 'failed', message: 'unreachable', isBroken: true } }),
    (w: FakeWorker) => w.onerror?.({ message: 'out of memory' }),
  ]) {
    const failed = drawPdf(job('bad'));
    await settle();
    const broken = worker();
    breakIt(broken);
    await assert.rejects(failed);
    assert.equal(broken.isTerminated, true);

    const next = drawPdf(job('good'));
    await settle();
    assert.notEqual(worker(), broken);
    worker().finish();
    assert.equal(await nameOf(next), 'good');
  }
});
