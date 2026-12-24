'use client';

import { useState } from 'react';
import { ChevronDown, Download, FileCode2, FileText, FileType2, Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { snackbars } from '@/components/snackbar';
import type { CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';
import { getIndustryCopy, resolveSectionHeading } from '@/lib/resume-presets';

import {
  downloadTypstPdf,
  exportCvJson,
  exportCvMarkdown,
  exportCvWordDoc,
  type PdfCompileLabels,
} from '../lib/export-utils';
import { getTemplateById } from '../lib/templates';
import styles from './export-menu.module.css';

function pdfLabelsOf(cv: CvDetail, locale: string): PdfCompileLabels {
  const design = cv.designConfig;
  const docLang = resolveDocumentLanguage(design?.documentLanguage, locale);
  const base = getDocumentPdfLabels(docLang);
  const tagsLabel = getIndustryCopy(design?.industry, docLang).projectTagsLabel;
  const isFullWidth = docLang === 'zh-CN' || docLang === 'zh-TW' || docLang === 'ja';
  return {
    docLang,
    templateName: getTemplateById(cv.templateId).name,
    summary: resolveSectionHeading('summary', design, base.summary, docLang),
    objective: base.objective,
    experience: resolveSectionHeading('experience', design, base.experience, docLang),
    education: resolveSectionHeading('education', design, base.education, docLang),
    skills: resolveSectionHeading('skills', design, base.skills, docLang),
    projects: resolveSectionHeading('projects', design, base.projects, docLang),
    languages: resolveSectionHeading('languages', design, base.languages, docLang),
    certifications: resolveSectionHeading('certifications', design, base.certifications, docLang),
    awards: resolveSectionHeading('awards', design, base.awards, docLang),
    volunteer: resolveSectionHeading('volunteer', design, base.volunteer, docLang),
    interests: resolveSectionHeading('interests', design, base.interests, docLang),
    references: resolveSectionHeading('references', design, base.references, docLang),
    present: base.present,
    technologies: `${tagsLabel}${isFullWidth ? '：' : ':'}`,
    confidentialResume: base.confidentialResume,
    curriculumVitae: base.curriculumVitae,
    pagePattern: base.pagePattern,
    candidateFallback: base.candidateFallback,
    fluency: base.fluency,
  };
}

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
  const [isPdfLoading, setPdfLoading] = useState(false);

  const downloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadTypstPdf(cv, pdfLabelsOf(cv, locale));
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
      { id: 'word', label: t('exportWord'), icon: <FileText />, onAction: () => exportCvWordDoc(cv) },
      { id: 'markdown', label: t('exportMarkdown'), icon: <FileType2 />, onAction: () => exportCvMarkdown(cv) },
      { id: 'json', label: t('exportJson'), icon: <FileCode2 />, onAction: () => exportCvJson(cv) },
      { id: 'print', label: t('printPdf'), icon: <Printer />, onAction: () => window.print() },
    ],
  };
}

/** The PDF button with the other formats beside it; on phones, where those are in ⋯, only the button. */
export function ExportMenu({ exports }: { exports: CvExports }) {
  const t = useTranslations('workbench.toolbar');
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
          isDisabled={isPdfLoading}
          onPress={() => void downloadPdf()}
        >
          <Download />
        </IconButton>
      </span>
    </>
  );
}
