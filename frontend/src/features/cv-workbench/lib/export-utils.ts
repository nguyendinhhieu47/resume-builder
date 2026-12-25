import type { CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '@/i18n/locales';
import { parseJsonResume } from '@/lib/cv-import';
import { getDocumentPdfLabels } from '@/lib/pdf-engine/pdf-labels';
import {
  generateResumePdfBlob,
  type ResumePdfLabels,
} from '@/lib/pdf-engine/resume-pdf-document';
import { toFileSlug } from '@/lib/file-slug';

import { cvMarkdown } from './export-markdown';
import { cvWordHtml } from './export-word';

function safeSlug(cv: CvDetail): string {
  return toFileSlug(cv.content.personalInfo.fullName || cv.title || '', 'resume');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export type PdfCompileLabels = ResumePdfLabels;

export async function downloadTypstPdf(
  cv: CvDetail,
  labels?: PdfCompileLabels
): Promise<void> {
  const docLang = resolveDocumentLanguage(
    cv.designConfig?.documentLanguage,
    labels?.docLang || 'en'
  );
  const resolvedLabels: PdfCompileLabels = {
    ...getDocumentPdfLabels(docLang),
    ...labels,
    docLang,
  };
  const pdfBlob = await generateResumePdfBlob(cv, resolvedLabels);
  triggerBlobDownload(pdfBlob, `${safeSlug(cv)}.pdf`);
}

export function exportCvJson(cv: CvDetail): void {
  const blob = new Blob([JSON.stringify(cv, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.json`);
}

export function exportCvMarkdown(cv: CvDetail, labels: PdfCompileLabels): void {
  const blob = new Blob([cvMarkdown(cv, labels)], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.md`);
}

export function exportCvWordDoc(cv: CvDetail, labels: PdfCompileLabels): void {
  const blob = new Blob(['\ufeff', cvWordHtml(cv, labels)], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `${safeSlug(cv)}.doc`);
}

export function parseImportedJsonToCv(rawText: string, currentCv: CvDetail): CvDetail {
  const draft = parseJsonResume(rawText, currentCv.title);
  const rawObj = JSON.parse(rawText) as { id?: unknown };
  const parsedId =
    typeof rawObj?.id === 'string' && rawObj.id.trim() ? rawObj.id.trim() : undefined;

  return {
    ...currentCv,
    id: parsedId || currentCv.id,
    title: draft.title || currentCv.title,
    templateId: draft.templateId || currentCv.templateId,
    ...(draft.designConfig
      ? { designConfig: { ...currentCv.designConfig, ...draft.designConfig } }
      : {}),
    content: draft.content,
    updatedAt: new Date().toISOString(),
  };
}
