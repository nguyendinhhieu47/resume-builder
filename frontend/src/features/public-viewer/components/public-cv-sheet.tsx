'use client';

import { useMemo, useState } from 'react';

// Not from the feature's index: that would bring the whole editor to this public page.
import { A4CanvasPreview } from '@/features/cv-workbench/components/canvas/a4-canvas-preview';
import { downloadTypstPdf } from '@/features/cv-workbench/lib/export-utils';
import { SAMPLE_CV_DATA } from '@/features/cv-workbench/lib/sample-data';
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
