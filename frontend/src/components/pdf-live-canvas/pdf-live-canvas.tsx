'use client';

/**
 * @file pdf-live-canvas.tsx
 * @description High-DPI PDF.js preview renderer using async `canvas.toBlob` + `URL.createObjectURL`
 * (avoiding synchronous main-thread PNG Base64 encoding and retaining the previous frame until ready).
 */

import React, { useEffect, useRef, useState } from 'react';
import { FileText, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { A4DocumentSkeleton } from '../skeleton';
import styles from './pdf-live-canvas.module.css';

export interface PdfCanvasPageMetric {
  pageNumber: number;
  width: number;
  height: number;
}

export interface PdfLiveCanvasLabels {
  zoomOut?: string;
  zoomIn?: string;
  resetZoom?: string;
  rendering?: string;
  generatingPreview?: string;
}

interface PdfLiveCanvasProps {
  blob: Blob | null;
  frameId?: number;
  onFrameCommitted?: (frameId: number) => void;
  rendering?: boolean;
  zoom: number;
  onZoomChange: (next: number) => void;
  pageLabelFormatter?: (current: number, total: number) => string;
  labels?: PdfLiveCanvasLabels;
  renderPageOverlay?: (args: {
    pageIndex: number;
    width: number;
    height: number;
  }) => React.ReactNode;
  renderCanvasOverlay?: (args: {
    pages: ReadonlyArray<PdfCanvasPageMetric>;
  }) => React.ReactNode;
  viewportRef?: React.RefObject<HTMLDivElement | null>;
}

interface PageBitmap {
  pageNumber: number;
  width: number;
  height: number;
  objectUrl: string;
}

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

function canvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob((pngBlob) => {
      if (pngBlob) {
        resolve(URL.createObjectURL(pngBlob));
      } else {
        resolve(canvas.toDataURL('image/png'));
      }
    }, 'image/png');
  });
}

function revokeBitmaps(bitmaps: PageBitmap[]) {
  for (const bmp of bitmaps) {
    if (bmp.objectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bmp.objectUrl);
    }
  }
}

export function PdfLiveCanvas({
  blob,
  frameId,
  onFrameCommitted,
  rendering = false,
  zoom,
  onZoomChange,
  pageLabelFormatter,
  labels,
  renderPageOverlay,
  renderCanvasOverlay,
  viewportRef,
}: PdfLiveCanvasProps) {
  const [pages, setPages] = useState<PageBitmap[]>([]);
  const activeBitmapsRef = useRef<PageBitmap[]>([]);
  const renderSeqRef = useRef(0);
  const onFrameCommittedRef = useRef(onFrameCommitted);

  useEffect(() => {
    onFrameCommittedRef.current = onFrameCommitted;
  }, [onFrameCommitted]);

  useEffect(() => {
    return () => {
      revokeBitmaps(activeBitmapsRef.current);
      activeBitmapsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!blob) return;
    let cancelled = false;
    const seq = ++renderSeqRef.current;

    void (async () => {
      const nextPages: PageBitmap[] = [];
      try {
        const [pdfjs, buffer] = await Promise.all([loadPdfJs(), blob.arrayBuffer()]);
        if (cancelled || seq !== renderSeqRef.current) return;

        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled || seq !== renderSeqRef.current) {
          void pdfDoc.destroy();
          return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const baseCssScale = (794 / 595.28) * zoom;

        for (let p = 1; p <= pdfDoc.numPages; p++) {
          const page = await pdfDoc.getPage(p);
          const cssViewport = page.getViewport({ scale: baseCssScale });
          const hiDpiViewport = page.getViewport({ scale: baseCssScale * dpr });

          const offscreen = document.createElement('canvas');
          offscreen.width = Math.ceil(hiDpiViewport.width);
          offscreen.height = Math.ceil(hiDpiViewport.height);
          const ctx = offscreen.getContext('2d');
          if (ctx) {
            await page.render({
              canvasContext: ctx,
              viewport: hiDpiViewport,
            }).promise;
            const objectUrl = await canvasToObjectUrl(offscreen);
            nextPages.push({
              pageNumber: p,
              width: Math.round(cssViewport.width),
              height: Math.round(cssViewport.height),
              objectUrl,
            });
          }
        }

        void pdfDoc.destroy();
        if (!cancelled && seq === renderSeqRef.current) {
          const prev = activeBitmapsRef.current;
          activeBitmapsRef.current = nextPages;
          setPages(nextPages);
          if (frameId !== undefined) {
            onFrameCommittedRef.current?.(frameId);
          }
          window.setTimeout(() => revokeBitmaps(prev), 150);
        } else {
          revokeBitmaps(nextPages);
        }
      } catch (err) {
        revokeBitmaps(nextPages);
        console.error('[PdfLiveCanvas] Failed to render PDF preview:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [blob, zoom, frameId]);

  const total = Math.max(pages.length, 1);

  return (
    <div ref={viewportRef} className={styles.viewport}>
      <div className={styles.controls}>
        <div className={styles.pageInfo}>
          <FileText size={13} />
          <span>
            {pageLabelFormatter ? pageLabelFormatter(1, total) : `Page 1 of ${total}`}
          </span>
        </div>

        <div className={styles.sep} />

        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.1).toFixed(2))))}
          title={labels?.zoomOut ?? 'Zoom Out'}
        >
          <ZoomOut size={13} />
        </button>
        <span className={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => onZoomChange(Math.min(1.6, Number((zoom + 0.1).toFixed(2))))}
          title={labels?.zoomIn ?? 'Zoom In'}
        >
          <ZoomIn size={13} />
        </button>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => onZoomChange(1.0)}
          title={labels?.resetZoom ?? 'Reset Zoom'}
        >
          <Maximize2 size={12} />
        </button>

        {rendering && (
          <span className={styles.statusPill}>{labels?.rendering ?? 'Rendering PDF...'}</span>
        )}
      </div>

      <div id="cv-print-sheet" className={styles.pagesStack}>
        {pages.length === 0 ? (
          <A4DocumentSkeleton
            width={Math.round(794 * zoom)}
            height={Math.round(1123 * zoom)}
            ariaLabel={labels?.generatingPreview ?? 'Generating live PDF preview'}
          />
        ) : (
          <>
            {pages.map((pg) => (
              <div
                key={pg.pageNumber}
                className={styles.pageFrame}
                data-pdf-page-index={pg.pageNumber - 1}
                style={{ width: pg.width, height: pg.height }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pg.objectUrl}
                  alt={`PDF Page ${pg.pageNumber}`}
                  width={pg.width}
                  height={pg.height}
                  className={styles.canvasSheet}
                />
                {renderPageOverlay
                  ? renderPageOverlay({
                      pageIndex: pg.pageNumber - 1,
                      width: pg.width,
                      height: pg.height,
                    })
                  : null}
              </div>
            ))}
            {renderCanvasOverlay
              ? renderCanvasOverlay({
                  pages: pages.map((pg) => ({
                    pageNumber: pg.pageNumber,
                    width: pg.width,
                    height: pg.height,
                  })),
                })
              : null}
          </>
        )}
      </div>
    </div>
  );
}
