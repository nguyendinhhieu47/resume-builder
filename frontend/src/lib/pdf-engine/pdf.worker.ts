/**
 * @file pdf.worker.ts
 * @description Draws PDFs away from the page, which stays free to answer while someone types: a page
 * takes 40 to 400 ms. Started by `pdf-worker-client.ts`.
 */

import { runPdfJob, warmPdfJob, type PdfJob, type PdfResult } from './render-job.ts';

export type WorkerRequest = { kind: 'draw'; job: PdfJob } | { kind: 'warm'; origin: string; fonts: string[] };

export type WorkerAnswer =
  | { kind: 'ready' }
  | { kind: 'drawn'; result: PdfResult }
  /** `isBroken`: the engine stopped half-way through and cannot be trusted with another document. */
  | { kind: 'failed'; message: string; isBroken: boolean };

/** The part of a worker's own scope this uses; the types of the page and of a worker exclude each other. */
const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (answer: WorkerAnswer, transfer?: Transferable[]) => void;
};

scope.onmessage = async ({ data }) => {
  if (data.kind === 'warm') return warmPdfJob(data.origin, data.fonts);
  try {
    const result = await runPdfJob(data.job);
    const isWhole = result.pdf.byteLength === result.pdf.buffer.byteLength;
    scope.postMessage({ kind: 'drawn', result }, isWhole ? [result.pdf.buffer as ArrayBuffer] : []);
  } catch (error) {
    scope.postMessage({
      kind: 'failed',
      message: error instanceof Error ? error.message : String(error),
      isBroken: error instanceof WebAssembly.RuntimeError,
    });
  }
};

scope.postMessage({ kind: 'ready' });
