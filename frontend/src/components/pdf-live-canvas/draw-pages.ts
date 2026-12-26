/**
 * @file draw-pages.ts
 * @description Draws a PDF with PDF.js, one image per page, off the main thread where possible:
 * `canvas.toBlob` + `URL.createObjectURL` instead of a synchronous Base64 PNG.
 */

import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';

import { loadPdfJs } from '@/lib/load-pdfjs';

import { PAGE_CSS_WIDTH } from './fit-zoom';
import { pageLinks, type PageLink } from './page-links';

export interface PageBitmap {
  pageNumber: number;
  width: number;
  height: number;
  objectUrl: string;
  links: PageLink[];
}

/** Width of A4 in points. */
const PAGE_PT_WIDTH = 595.28;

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

/**
 * Draws one PDF after another. The last one stays open, so another zoom does not read it again.
 */
export function createPageDrawer() {
  let open: { blob: Blob; task: Promise<PDFDocumentLoadingTask> } | null = null;

  const close = () => {
    void open?.task.then((task) => task.destroy()).catch(() => {});
    open = null;
  };

  const read = async (blob: Blob): Promise<PDFDocumentProxy> => {
    if (open?.blob !== blob) {
      close();
      const task = Promise.all([loadPdfJs(), blob.arrayBuffer()]).then(([pdfjs, buffer]) =>
        pdfjs.getDocument({ data: new Uint8Array(buffer) }),
      );
      open = { blob, task };
    }
    const mine = open!;
    try {
      return await (await mine.task).promise;
    } catch (error) {
      // So that trying again reads it again.
      if (open === mine) close();
      throw error;
    }
  };

  /** Null when it was aborted before the last page was done. */
  const draw = async (blob: Blob, zoom: number, signal: AbortSignal): Promise<PageBitmap[] | null> => {
    const bitmaps: PageBitmap[] = [];
    let isDone = false;
    try {
      const pdf = await read(blob);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssScale = (PAGE_CSS_WIDTH / PAGE_PT_WIDTH) * zoom;

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        if (signal.aborted) return null;
        const page = await pdf.getPage(pageNumber);
        const cssViewport = page.getViewport({ scale: cssScale });
        const viewport = page.getViewport({ scale: cssScale * dpr });
        const canvas = document.createElement('canvas');
        // Rounded down: a last row the page only half covers would be a white line on dark paper.
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const canvasContext = canvas.getContext('2d');
        if (!canvasContext) throw new Error('The browser gave no canvas to draw on');
        const rendering = page.render({ canvasContext, viewport });
        const cancel = () => rendering.cancel();
        signal.addEventListener('abort', cancel, { once: true });
        await rendering.promise;
        signal.removeEventListener('abort', cancel);
        bitmaps.push({
          pageNumber,
          width: Math.round(cssViewport.width),
          height: Math.round(cssViewport.height),
          objectUrl: await canvasToObjectUrl(canvas),
          links: pageLinks(await page.getAnnotations(), cssViewport),
        });
      }
      if (signal.aborted) return null;
      isDone = true;
      return bitmaps;
    } catch (error) {
      // Cancelled, or closed for the next PDF.
      if (signal.aborted) return null;
      throw error;
    } finally {
      if (!isDone) revokeBitmaps(bitmaps);
    }
  };

  return { draw, close };
}
