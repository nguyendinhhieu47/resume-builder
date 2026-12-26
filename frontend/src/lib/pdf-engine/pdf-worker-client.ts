/**
 * @file pdf-worker-client.ts
 * @description Sends documents to the PDF worker, one at a time. Where a worker cannot start, they are
 * drawn in the page.
 */

import type { WorkerAnswer, WorkerRequest } from './pdf.worker.ts';
import { runPdfJob, warmPdfJob, type PdfJob, type PdfResult } from './render-job.ts';

interface Waiting {
  job: PdfJob;
  signal?: AbortSignal;
  resolve: (result: PdfResult) => void;
  reject: (reason: unknown) => void;
}

/** `null`: this browser has no worker for us, so the page does the work. */
let starting: Promise<Worker | null> | null = null;
const queue: Waiting[] = [];
let isBusy = false;

/** The next document gets a new one. */
function discard(worker: Worker) {
  worker.terminate();
  starting = null;
}

function startWorker(): Promise<Worker | null> {
  starting ??= new Promise((resolve) => {
    if (typeof Worker === 'undefined') return resolve(null);
    let worker: Worker;
    try {
      worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return resolve(null);
    }
    worker.onmessage = () => {
      worker.onerror = () => discard(worker);
      resolve(worker);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };
  });
  return starting;
}

function drawIn(worker: Worker, job: PdfJob): Promise<PdfResult> {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      if (data.kind === 'drawn') return resolve(data.result);
      if (data.kind !== 'failed') return;
      if (data.isBroken) discard(worker);
      reject(new Error(data.message));
    };
    worker.onerror = (event) => {
      discard(worker);
      reject(new Error(event.message || 'The PDF worker stopped'));
    };
    worker.postMessage({ kind: 'draw', job } satisfies WorkerRequest);
  });
}

async function workOff(): Promise<void> {
  if (isBusy) return;
  isBusy = true;
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { job, signal, resolve, reject } = next;
    if (signal?.aborted) {
      reject(signal.reason);
      continue;
    }
    try {
      const worker = await startWorker();
      resolve(await (worker ? drawIn(worker, job) : runPdfJob(job)));
    } catch (error) {
      reject(error);
    }
  }
  isBusy = false;
}

/** `signal` drops the document while it waits for its turn; once it is being drawn it is finished. */
export function drawPdf(job: PdfJob, signal?: AbortSignal): Promise<PdfResult> {
  return new Promise((resolve, reject) => {
    queue.push({ job, signal, resolve, reject });
    void workOff();
  });
}

export function warmPdfWorker(origin: string, fonts: string[]): void {
  void startWorker().then((worker) => {
    if (worker) worker.postMessage({ kind: 'warm', origin, fonts } satisfies WorkerRequest);
    else warmPdfJob(origin, fonts);
  });
}
