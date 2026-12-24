'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { NativeButton } from '@/components/native-button';
import { PdfLiveCanvas } from '@/components/pdf-live-canvas';
import {
  downloadStoredDocumentPdf,
  generateStoredDocumentPdfBlob,
} from '@/lib/pdf-engine/pdf-thumbnail';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

import styles from './public-viewer.module.css';
import { ViewerFrame, type SheetProps } from './viewer-frame';

type Preview = { blob: Blob } | { failed: true } | null;

export function PublicLetterSheet({ doc, ...frame }: SheetProps & { doc: StoredDocumentRecord }) {
  const t = useTranslations('workspace.publicViewer');
  const tCanvas = useTranslations('workbench.canvas');
  const locale = useLocale();
  const [zoom, setZoom] = useState(0.95);
  const [preview, setPreview] = useState<Preview>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    generateStoredDocumentPdfBlob(doc, locale).then(
      (blob) => !cancelled && setPreview({ blob }),
      (error) => {
        console.error('[PublicLetterSheet] PDF render error:', error);
        if (!cancelled) setPreview({ failed: true });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [doc, locale, attempt]);

  const retry = useCallback(() => {
    setPreview(null);
    setAttempt((n) => n + 1);
  }, []);
  const failed = preview !== null && 'failed' in preview;

  return (
    <ViewerFrame
      {...frame}
      title={doc.title}
      views={doc.viewCount ?? 0}
      download={() => downloadStoredDocumentPdf(doc, locale)}
      canDownload={!failed}
    >
      {failed ? (
        <div className={styles.previewError}>
          <p role="alert">{t('previewFailed')}</p>
          <NativeButton onClick={retry}>{t('retry')}</NativeButton>
        </div>
      ) : (
        <PdfLiveCanvas
          blob={preview && 'blob' in preview ? preview.blob : null}
          rendering={preview === null}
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
            failed: tCanvas('previewFailed'),
            retry: tCanvas('retry'),
          }}
        />
      )}
    </ViewerFrame>
  );
}
