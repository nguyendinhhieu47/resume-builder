'use client';

import { useMemo, useState } from 'react';

import { A4CanvasPreview, SAMPLE_CV_DATA, downloadTypstPdf } from '@/features/cv-workbench';
import { toCvDetail, type StoredDocumentRecord } from '@/lib/workspace-store';

import { ViewerFrame, type SheetProps } from './viewer-frame';

export function PublicCvSheet({ doc, ...frame }: SheetProps & { doc: StoredDocumentRecord }) {
  const [zoom, setZoom] = useState(0.95);
  // The fallback is never used: a document without content does not reach this sheet.
  const cv = useMemo(() => toCvDetail(doc, SAMPLE_CV_DATA), [doc]);

  return (
    <ViewerFrame
      {...frame}
      title={cv.title}
      views={cv.viewCount ?? 0}
      download={() => downloadTypstPdf(cv)}
    >
      <A4CanvasPreview builder={{ cv, zoom, setZoom }} />
    </ViewerFrame>
  );
}
