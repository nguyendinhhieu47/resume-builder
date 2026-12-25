'use client';

import { LoaderCircle, Minus, Plus } from 'lucide-react';

import { NativeIconButton } from '../native-icon-button';
import { MAX_ZOOM } from './fit-zoom';
import type { PdfLiveCanvasLabels } from './pdf-live-canvas';
import styles from './zoom-bar.module.css';

interface ZoomBarProps {
  zoom: number;
  minZoom: number;
  onZoomChange: (next: number) => void;
  onReset: () => void;
  /** Null until the document was drawn once. */
  pageCount: number | null;
  isBusy: boolean;
  labels: PdfLiveCanvasLabels;
}

const STEP = 0.1;

export function ZoomBar({ zoom, minZoom, onZoomChange, onReset, pageCount, isBusy, labels }: ZoomBarProps) {
  const step = (by: number) => onZoomChange(Math.min(MAX_ZOOM, Math.max(minZoom, Number((zoom + by).toFixed(2)))));
  const percent = `${Math.round(zoom * 100)}%`;
  // Not `disabled`: the button would lose the focus on the press that reaches the limit.
  const limit = (isAtLimit: boolean) =>
    isAtLimit ? { 'aria-disabled': true, 'data-disabled': '' } : undefined;

  return (
    <div className={styles.bar}>
      <NativeIconButton
        aria-label={labels.zoomOut}
        title={labels.zoomOut}
        onClick={() => step(-STEP)}
        {...limit(zoom <= minZoom)}
      >
        <Minus />
      </NativeIconButton>
      <button
        type="button"
        className={styles.percent}
        aria-label={`${percent}, ${labels.resetZoom}`}
        title={labels.resetZoom}
        onClick={onReset}
      >
        {percent}
      </button>
      <NativeIconButton
        aria-label={labels.zoomIn}
        title={labels.zoomIn}
        onClick={() => step(STEP)}
        {...limit(zoom >= MAX_ZOOM)}
      >
        <Plus />
      </NativeIconButton>
      {pageCount === null ? null : <span className={styles.divider} aria-hidden="true" />}
      <span className={styles.pages}>
        {pageCount === null ? null : labels.pageCount(pageCount)}
        {/* Always there, so that the bar does not move with every keystroke. */}
        <span className={styles.busy} data-busy={isBusy || undefined} title={isBusy ? labels.rendering : undefined}>
          <LoaderCircle aria-hidden="true" />
        </span>
      </span>
    </div>
  );
}
