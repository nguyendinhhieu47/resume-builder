/**
 * @file static-files.ts
 * @description Addresses of the large files in `public/`. The hash of the file is part of the
 * address, so browsers keep it for a year (see `next.config.ts`) and still get a new one at once.
 * `static-files.test.ts` tells the new hash after an update.
 */

export const PDF_ENGINE_PATH = '/forme_bg.wasm?v=b3ebb088';
export const PDFJS_WORKER_PATH = '/pdf.worker.min.mjs?v=1baa1844';
