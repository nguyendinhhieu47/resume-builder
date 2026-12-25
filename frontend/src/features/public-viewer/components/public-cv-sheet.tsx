'use client';

import { useMemo, useState } from 'react';
import { useLocale } from 'next-intl';

// Not from the feature's index: that would bring the whole editor to this public page.
import { A4CanvasPreview } from '@/features/cv-workbench/components/canvas/a4-canvas-preview';
import { downloadTypstPdf } from '@/features/cv-workbench/lib/export-utils';
import { SAMPLE_CV_DATA } from '@/features/cv-workbench/lib/sample-data';
import { cvPdfLabels } from '@/lib/cv-pdf-labels';
import { normalizeLegacyPersonalLinks } from '@/lib/resume-presets';
import { toCvDetail, type StoredDocumentRecord } from '@/lib/workspace-store';

import { ViewerFrame, type SheetProps } from './viewer-frame';

export function PublicCvSheet({ doc, ...frame }: SheetProps & { doc: StoredDocumentRecord }) {
  const locale = useLocale();
  const [zoom, setZoom] = useState(0.95);
  const [hasFailed, setFailed] = useState(false);
  // The fallback is never used: a document without content does not reach this sheet.
  // As the builder shows it: with the old LinkedIn and GitHub fields among the profiles.
  const cv = useMemo(() => normalizeLegacyPersonalLinks(toCvDetail(doc, SAMPLE_CV_DATA)), [doc]);

  return (
    <ViewerFrame
      {...frame}
      title={cv.title}
      views={cv.viewCount ?? 0}
      // The same words as the preview, so the file is what the reader saw.
      download={() => downloadTypstPdf(cv, cvPdfLabels(cv, locale))}
      canDownload={!hasFailed}
    >
      <A4CanvasPreview builder={{ cv, zoom, setZoom }} onFailedChange={setFailed} />
    </ViewerFrame>
  );
}
