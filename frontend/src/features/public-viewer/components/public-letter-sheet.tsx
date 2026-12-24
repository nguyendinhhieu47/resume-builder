'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import {
  downloadStoredDocumentPdf,
  generateStoredDocumentPdfBlob,
} from '@/lib/pdf-engine/pdf-thumbnail';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

import { ViewerFrame, type SheetProps } from './viewer-frame';

export function PublicLetterSheet({ doc, ...frame }: SheetProps & { doc: StoredDocumentRecord }) {
  const t = useTranslations('workspace.publicViewer');
  const tCanvas = useTranslations('workbench.canvas');
  const locale = useLocale();
  const [zoom, setZoom] = useState(0.95);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failures, setFailures] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    generateStoredDocumentPdfBlob(doc, locale).then(
      (next) => {
        if (cancelled) return;
        setBlob(next);
        setFailures(0);
      },
      (error) => {
        console.error('[PublicLetterSheet] PDF render error:', error);
        if (!cancelled) setFailures((count) => count + 1);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [doc, locale, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return (
    <ViewerFrame
      {...frame}
      title={doc.title}
      views={doc.viewCount ?? 0}
      download={() => downloadStoredDocumentPdf(doc, locale)}
      canDownload={failures === 0}
    >
      <PdfLiveCanvas
        blob={blob}
        rendering={blob === null && failures === 0}
        failures={failures}
        onRetry={retry}
        zoom={zoom}
        onZoomChange={setZoom}
        labels={{
          zoomOut: tCanvas('zoomOut'),
          zoomIn: tCanvas('zoomIn'),
          resetZoom: tCanvas('resetZoom'),
          rendering: tCanvas('renderingStatus'),
          generatingPreview: tCanvas('generatingPreview'),
          pageCount: (count) => tCanvas('pageCount', { count }),
          pageAlt: (page) => tCanvas('pageAlt', { page }),
          failed: t('previewFailed'),
          retry: t('retry'),
        }}
      />
    </ViewerFrame>
  );
}
