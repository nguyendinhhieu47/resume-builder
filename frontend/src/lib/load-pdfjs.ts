/**
 * @file load-pdfjs.ts
 * @description The one place that loads PDF.js.
 */

import { PDFJS_WORKER_PATH } from './static-files.ts';

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

/** The worker as an address in memory, so that starting it needs no connection. */
async function loadWorker(): Promise<string> {
  const response = await fetch(PDFJS_WORKER_PATH);
  if (!response.ok) throw new Error(`The PDF.js worker did not load (${response.status})`);
  // A module worker starts only from a file with a script's type.
  return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'text/javascript' }));
}

/**
 * Loads PDF.js once. After a failure the next call tries again. PDF.js remembers for ever that its
 * worker did not load, so it only gets one that has arrived.
 */
export function loadPdfJs() {
  pdfjsPromise ??= Promise.all([import('pdfjs-dist'), loadWorker()])
    .then(([pdfjs, workerSrc]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
      return pdfjs;
    })
    .catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  return pdfjsPromise;
}
