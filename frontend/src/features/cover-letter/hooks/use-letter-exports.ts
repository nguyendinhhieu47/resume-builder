'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  downloadCoverLetterPdf,
  exportCoverLetterJson,
  exportCoverLetterMarkdown,
  exportCoverLetterWord,
} from '../lib/export-cover-letter';
import type { CoverLetterEditor } from './use-cover-letter';

/** Downloads of the letter as it is now. `print` opens the browser's dialog on the preview. */
export function useLetterExports({ current, notify }: CoverLetterEditor) {
  const t = useTranslations('workspace.coverLetter');
  const [isPdfLoading, setPdfLoading] = useState(false);

  const print = () => window.print();

  const downloadPdf = async () => {
    const letter = current()?.letter;
    if (!letter) return;
    setPdfLoading(true);
    try {
      await downloadCoverLetterPdf(letter);
      notify(t('pdfSuccess'));
    } catch {
      notify(t('pdfError'));
      window.setTimeout(print, 350);
    } finally {
      setPdfLoading(false);
    }
  };

  const download = (kind: 'word' | 'markdown' | 'json') => {
    const letter = current()?.letter;
    if (!letter) return;
    if (kind === 'word') exportCoverLetterWord(letter);
    if (kind === 'markdown') exportCoverLetterMarkdown(letter);
    if (kind === 'json') exportCoverLetterJson(letter);
    notify(t(`${kind}Success`));
  };

  return { isPdfLoading, downloadPdf, download, print };
}

export type LetterExports = ReturnType<typeof useLetterExports>;
