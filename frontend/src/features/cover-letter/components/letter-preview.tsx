'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { computeFitZoom, PdfLiveCanvas } from '@/components/pdf-live-canvas';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { generateCoverLetterPdfBlob } from '@/lib/pdf-engine/cover-letter-pdf-document';

import styles from './letter-preview.module.css';

const RENDER_DELAY_MS = 160;
const RESIZE_DELAY_MS = 120;
const SCROLLBAR_WIDTH = 8;

/** The letter's PDF, the same as the exported one. The page fits the pane until someone zooms. */
export function LetterPreview({ letter }: { letter: CoverLetterDetail }) {
  const t = useTranslations('workspace.coverLetter');
  const tCanvas = useTranslations('workbench.canvas');
  const root = useRef<HTMLDivElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [isRendering, setRendering] = useState(false);
  const [failures, setFailures] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [fitZoom, setFitZoom] = useState(1);
  const [chosenZoom, setChosenZoom] = useState<number | null>(null);

  // A save changes the letter's id, which is not on the page. The latest letter is read when the
  // timer fires.
  const latest = useRef(letter);
  useEffect(() => {
    latest.current = letter;
  });
  const { title, content, designConfig } = letter;
  useEffect(() => {
    const change = new AbortController();
    const { signal } = change;
    const timer = window.setTimeout(() => {
      setRendering(true);
      generateCoverLetterPdfBlob(latest.current, signal)
        .then(
          (next) => {
            if (signal.aborted) return;
            setBlob(next);
            setFailures(0);
          },
          (error) => {
            if (signal.aborted) return;
            console.error('[LetterPreview] The PDF could not be made:', error);
            setFailures((count) => count + 1);
          },
        )
        .finally(() => !signal.aborted && setRendering(false));
    }, RENDER_DELAY_MS);
    return () => {
      change.abort();
      window.clearTimeout(timer);
    };
  }, [title, content, designConfig, attempt]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    if (!root.current) return;
    let timer: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      if (width <= 0) return; // Hidden: a phone shows one pane at a time.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setFitZoom(computeFitZoom(width - SCROLLBAR_WIDTH)), RESIZE_DELAY_MS);
    });
    observer.observe(root.current);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={root} className={styles.preview}>
      <div className={styles.canvas}>
        <PdfLiveCanvas
          blob={blob}
          rendering={isRendering}
          failures={failures}
          onRetry={retry}
          zoom={chosenZoom ?? fitZoom}
          // On a narrow screen the canvas asks for the fitting zoom itself; that is not a choice.
          onZoomChange={(next) => setChosenZoom(Math.abs(next - fitZoom) < 0.02 ? null : next)}
          labels={{
            zoomOut: tCanvas('zoomOut'),
            zoomIn: tCanvas('zoomIn'),
            resetZoom: tCanvas('resetZoom'),
            rendering: tCanvas('renderingStatus'),
            generatingPreview: tCanvas('generatingPreview'),
            pageCount: (count) => t('pageCount', { count }),
            pageAlt: (page) => tCanvas('pageAlt', { page }),
            failed: t('previewError'),
            retry: tCanvas('retry'),
          }}
        />
      </div>
    </div>
  );
}
