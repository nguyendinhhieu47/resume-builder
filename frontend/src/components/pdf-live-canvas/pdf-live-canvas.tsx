'use client';

/**
 * @file pdf-live-canvas.tsx
 * @description High-DPI PDF.js preview: the drawn pages, with the zoom bar over them. The previous
 * pages stay on screen until the next ones are ready.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import { loadPdfJs } from '@/lib/load-pdfjs';
import { COMPACT_LAYOUT_QUERY, matchesMediaQuery } from '@/lib/use-media-query';

import { A4DocumentSkeleton } from '../skeleton';
import { createPageDrawer, revokeBitmaps, type PageBitmap } from './draw-pages';
import { NO_FAILURE, afterCount, afterRetry } from './failure-alert';
import { PAGE_CSS_WIDTH, computeFitZoom, minZoomFor } from './fit-zoom';
import { PreviewFailure } from './preview-failure';
import { ZoomBar } from './zoom-bar';
import styles from './pdf-live-canvas.module.css';

export type PdfCanvasPageMetric = Omit<PageBitmap, 'objectUrl' | 'links'>;

export interface PdfLiveCanvasLabels {
  zoomOut: string;
  zoomIn: string;
  resetZoom: string;
  rendering: string;
  generatingPreview: string;
  pageCount: (count: number) => string;
  /** Text alternative of one page's image. */
  pageAlt: (page: number) => string;
  failed: string;
  retry: string;
}

interface PdfLiveCanvasProps {
  blob: Blob | null;
  frameId?: number;
  onFrameCommitted?: (frameId: number) => void;
  rendering?: boolean;
  /** How often in a row the caller could not make the PDF; 0 when it could. */
  failures?: number;
  /** Makes the PDF again. */
  onRetry?: () => void;
  zoom: number;
  onZoomChange: (next: number) => void;
  labels: PdfLiveCanvasLabels;
  renderPageOverlay?: (args: {
    pageIndex: number;
    width: number;
    height: number;
    /** Width of the visible canvas; 0 until it was measured. */
    viewportWidth: number;
  }) => React.ReactNode;
  renderCanvasOverlay?: (args: {
    pages: ReadonlyArray<PdfCanvasPageMetric>;
  }) => React.ReactNode;
  viewportRef?: React.RefObject<HTMLDivElement | null>;
  /** The links of the PDF can be pressed. Not where a press on the page edits it. */
  hasLinks?: boolean;
}

/** Focusable only while it has the focus: otherwise a press beside the page would take it. */
function focusOnce(element: HTMLElement) {
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
  element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true });
}

export function PdfLiveCanvas({
  blob,
  frameId,
  onFrameCommitted,
  rendering = false,
  failures = 0,
  onRetry,
  zoom,
  onZoomChange,
  labels,
  renderPageOverlay,
  renderCanvasOverlay,
  viewportRef,
  hasLinks = false,
}: PdfLiveCanvasProps) {
  const [pages, setPages] = useState<PageBitmap[]>([]);
  const activeBitmapsRef = useRef<PageBitmap[]>([]);
  const [drawer] = useState(createPageDrawer);
  const onFrameCommittedRef = useRef(onFrameCommitted);
  const [viewportWidth, setViewportWidth] = useState(0);
  const fitZoom = computeFitZoom(viewportWidth);
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  const onZoomChangeRef = useRef(onZoomChange);
  // The PDF was made, but could not be drawn.
  const [drawFailures, setDrawFailures] = useState(0);
  const [drawAttempt, setDrawAttempt] = useState(0);
  const [alert, setAlert] = useState(NO_FAILURE);
  const wasRetried = useRef(false);

  useEffect(() => {
    onFrameCommittedRef.current = onFrameCommitted;
    zoomRef.current = zoom;
    onZoomChangeRef.current = onZoomChange;
  }, [onFrameCommitted, zoom, onZoomChange]);

  const setViewportRef = useCallback(
    (el: HTMLDivElement | null) => {
      setViewportEl(el);
      if (viewportRef) viewportRef.current = el;
    },
    [viewportRef]
  );

  // On phones and portrait tablets, shrink the page to the viewport width whenever that width
  // changes (first shown, rotated). Zooming in afterwards is left alone until the next resize.
  useEffect(() => {
    if (!viewportEl || typeof ResizeObserver === 'undefined') return;
    let lastWidth = 0;
    const observer = new ResizeObserver((entries) => {
      // clientWidth includes the viewport padding that computeFitZoom accounts for.
      const width = (entries[0]?.target as HTMLElement | undefined)?.clientWidth ?? 0;
      if (width <= 0 || Math.abs(width - lastWidth) < 1) return;
      lastWidth = width;
      setViewportWidth(width);
      if (
        matchesMediaQuery(COMPACT_LAYOUT_QUERY) &&
        PAGE_CSS_WIDTH * zoomRef.current > width - 32
      ) {
        onZoomChangeRef.current(computeFitZoom(width));
      }
    });
    observer.observe(viewportEl);
    return () => observer.disconnect();
  }, [viewportEl]);

  useEffect(() => {
    // Ahead of the first PDF. If it fails, drawing that PDF tries again and tells.
    loadPdfJs().catch(() => {});
    return () => {
      revokeBitmaps(activeBitmapsRef.current);
      activeBitmapsRef.current = [];
      drawer.close();
    };
  }, [drawer]);

  useEffect(() => {
    if (!blob) return;
    const stop = new AbortController();
    drawer
      .draw(blob, zoom, stop.signal)
      .then((next) => {
        if (!next) return;
        const previous = activeBitmapsRef.current;
        activeBitmapsRef.current = next;
        setPages(next);
        setDrawFailures(0);
        if (frameId !== undefined) onFrameCommittedRef.current?.(frameId);
        window.setTimeout(() => revokeBitmaps(previous), 150);
      })
      .catch((error) => {
        console.error('[PdfLiveCanvas] Failed to render PDF preview:', error);
        if (!stop.signal.aborted) setDrawFailures((count) => count + 1);
      });
    return () => stop.abort();
  }, [drawer, blob, zoom, frameId, drawAttempt]);

  const failureCount = failures + drawFailures;
  if (failureCount !== alert.count) setAlert(afterCount(alert, failureCount));
  const retry = () => {
    wasRetried.current = true;
    setAlert(afterRetry);
    if (failures > 0) onRetry?.();
    if (drawFailures > 0) setDrawAttempt((count) => count + 1);
  };

  // The retry button is gone, and the keyboard focus with it.
  useEffect(() => {
    if (failureCount > 0 || !wasRetried.current) return;
    wasRetried.current = false;
    if (viewportEl && document.activeElement === document.body) focusOnce(viewportEl);
  }, [failureCount, viewportEl]);

  return (
    <div ref={setViewportRef} className={styles.viewport}>
      <div className={styles.controls}>
        <ZoomBar
          zoom={zoom}
          minZoom={minZoomFor(fitZoom)}
          onZoomChange={onZoomChange}
          onReset={() => onZoomChange(matchesMediaQuery(COMPACT_LAYOUT_QUERY) ? Math.min(1, fitZoom) : 1)}
          pageCount={pages.length || null}
          isBusy={rendering || alert.isRetrying}
          labels={labels}
        />
        {failureCount > 0 ? (
          <PreviewFailure
            message={labels.failed}
            retryLabel={labels.retry}
            alertId={alert.alerts}
            isRetrying={alert.isRetrying}
            onRetry={retry}
          />
        ) : null}
      </div>

      <div id="cv-print-sheet" className={styles.pagesStack}>
        {pages.length === 0 && failureCount === 0 ? (
          <A4DocumentSkeleton
            width={Math.round(PAGE_CSS_WIDTH * zoom)}
            height={Math.round(1123 * zoom)}
            ariaLabel={labels.generatingPreview}
          />
        ) : null}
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
              alt={labels.pageAlt(pg.pageNumber)}
              width={pg.width}
              height={pg.height}
              className={styles.canvasSheet}
            />
            {hasLinks
              ? pg.links.map(({ url, label, ...box }, index) => (
                  <a
                    key={index}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.link}
                    style={box}
                    aria-label={label}
                    aria-hidden={label === undefined || undefined}
                    tabIndex={label === undefined ? -1 : undefined}
                  />
                ))
              : null}
            {renderPageOverlay?.({ pageIndex: pg.pageNumber - 1, width: pg.width, height: pg.height, viewportWidth })}
          </div>
        ))}
        {pages.length > 0 ? renderCanvasOverlay?.({ pages }) : null}
      </div>
    </div>
  );
}
