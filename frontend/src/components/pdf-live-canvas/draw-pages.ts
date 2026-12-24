/**
 * @file draw-pages.ts
 * @description Draws a PDF with PDF.js, one image per page, off the main thread where possible:
 * `canvas.toBlob` + `URL.createObjectURL` instead of a synchronous Base64 PNG.
 */

import { PAGE_CSS_WIDTH } from './fit-zoom';

export interface PageBitmap {
  pageNumber: number;
  width: number;
  height: number;
  objectUrl: string;
}

const WORKER_URL = '/pdf.worker.min.mjs';
/** Width of A4 in points. */
const PAGE_PT_WIDTH = 595.28;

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

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob((png) => resolve(png ? URL.createObjectURL(png) : canvas.toDataURL('image/png')), 'image/png');
  });
}

export function revokeBitmaps(bitmaps: PageBitmap[]) {
  for (const { objectUrl } of bitmaps) {
    if (objectUrl.startsWith('blob:')) URL.revokeObjectURL(objectUrl);
  }
}

/** Null when `isStale` turned true before the last page was done. */
export async function drawPages(blob: Blob, zoom: number, isStale: () => boolean): Promise<PageBitmap[] | null> {
  const [pdfjs, buffer] = await Promise.all([loadPdfJs(), blob.arrayBuffer()]);
  if (isStale()) return null;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const bitmaps: PageBitmap[] = [];
  let isDone = false;
  try {
    const pdf = await loadingTask.promise;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssScale = (PAGE_CSS_WIDTH / PAGE_PT_WIDTH) * zoom;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      if (isStale()) return null;
      const page = await pdf.getPage(pageNumber);
      const cssViewport = page.getViewport({ scale: cssScale });
      const viewport = page.getViewport({ scale: cssScale * dpr });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const canvasContext = canvas.getContext('2d');
      if (!canvasContext) throw new Error('The browser gave no canvas to draw on');
      await page.render({ canvasContext, viewport }).promise;
      bitmaps.push({
        pageNumber,
        width: Math.round(cssViewport.width),
        height: Math.round(cssViewport.height),
        objectUrl: await canvasToObjectUrl(canvas),
      });
    }
    if (isStale()) return null;
    isDone = true;
    return bitmaps;
  } finally {
    if (!isDone) revokeBitmaps(bitmaps);
    void loadingTask.destroy();
  }
}
