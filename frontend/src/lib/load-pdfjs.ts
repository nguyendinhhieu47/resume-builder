/**
 * @file load-pdfjs.ts
 * @description The one place that loads PDF.js.
 */

const WORKER_URL = '/pdf.worker.min.mjs';

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

/** Loads PDF.js once. After a failure the next call tries again. */
export function loadPdfJs() {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    // PDF.js remembers for ever that its worker did not load, so it only gets to try when it can.
    fetch(WORKER_URL, { method: 'HEAD' }).then((response) => {
      if (!response.ok) throw new Error(`The PDF.js worker did not load (${response.status})`);
    }),
  ])
    .then(([pdfjs]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = WORKER_URL;
      return pdfjs;
    })
    .catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  return pdfjsPromise;
}
