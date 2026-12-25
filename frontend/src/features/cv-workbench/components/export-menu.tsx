'use client';

import { useState } from 'react';
import { ChevronDown, Download, FileCode2, FileText, FileType2, Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import type { CvDetail } from '@/contracts/cv.contract';
import { cvPdfLabels } from '@/lib/cv-pdf-labels';

import { downloadTypstPdf, exportCvJson, exportCvMarkdown, exportCvWordDoc } from '../lib/export-utils';
import styles from './export-menu.module.css';

export interface CvExports {
  isPdfLoading: boolean;
  downloadPdf: () => Promise<void>;
  /** Every other format, and printing. */
  formats: MenuEntry[];
}

/** Downloads of the CV on screen. If the PDF cannot be made, the browser's print window opens. */
export function useCvExports(cv: CvDetail): CvExports {
  const t = useTranslations('workbench.toolbar');
  const locale = useLocale();
  const labels = cvPdfLabels(cv, locale);
  const [isPdfLoading, setPdfLoading] = useState(false);

  const downloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadTypstPdf(cv, labels);
    } catch (error) {
      console.error('[CvExports] The PDF could not be made:', error);
      snackbars.add({ text: t('pdfFallbackToast'), closeLabel: t('close') });
      window.setTimeout(() => window.print(), 400);
    } finally {
      setPdfLoading(false);
    }
  };

  return {
    isPdfLoading,
    downloadPdf,
    formats: [
      { id: 'word', label: t('exportWord'), icon: <FileText />, onAction: () => exportCvWordDoc(cv, labels) },
      { id: 'markdown', label: t('exportMarkdown'), icon: <FileType2 />, onAction: () => exportCvMarkdown(cv, labels) },
      { id: 'json', label: t('exportJson'), icon: <FileCode2 />, onAction: () => exportCvJson(cv) },
      { id: 'print', label: t('printPdf'), icon: <Printer />, onAction: () => window.print() },
    ],
  };
}

/** The PDF button with the other formats beside it; on phones, where those are in ⋯, only the button. */
export function ExportMenu({ exports }: { exports: CvExports }) {
  const t = useTranslations('workbench.toolbar');
  const tCanvas = useTranslations('workbench.canvas');
  const { isPdfLoading, downloadPdf, formats } = exports;

  return (
    <>
      <span className={styles.split}>
        <Button
          className={styles.main}
          icon={<Download />}
          isLoading={isPdfLoading}
          onPress={() => void downloadPdf()}
        >
          {t('downloadPdf')}
        </Button>
        <MenuButton
          aria-label={t('moreExportFormats')}
          placement="bottom end"
          items={formats}
          trigger={
            <IconButton variant="filled" className={styles.more} aria-label={t('moreExportFormats')}>
              <ChevronDown />
            </IconButton>
          }
        />
      </span>
      <span className={styles.compact}>
        <IconButton
          variant="filled"
          aria-label={t('downloadPdf')}
          isLoading={isPdfLoading}
          loadingLabel={tCanvas('renderingStatus')}
          onPress={() => void downloadPdf()}
        >
          <Download />
        </IconButton>
      </span>
    </>
  );
}
