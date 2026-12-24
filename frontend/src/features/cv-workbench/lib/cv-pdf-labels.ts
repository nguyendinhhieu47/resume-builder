/**
 * @file cv-pdf-labels.ts
 * @description The words the PDF engine writes into a CV by itself: headings, "Present", the page
 * number. The preview and every download take them from here, so the two are the same file.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { resolveDocumentLanguage } from '../../../i18n/locales.ts';
import { getDocumentPdfLabels } from '../../../lib/pdf-engine/pdf-labels.ts';
import type { ResumePdfLabels } from '../../../lib/pdf-engine/pdf-theme.ts';
import { getIndustryCopy, resolveSectionHeading } from '../../../lib/resume-presets.ts';
import { getTemplateById } from './templates.ts';

const FULL_WIDTH_COLON = new Set<string>(['zh-CN', 'zh-TW', 'ja']);

/** `locale` is the reader's language, for a CV that has none of its own. */
export function cvPdfLabels(
  { designConfig: design, templateId }: Pick<CvDetail, 'designConfig' | 'templateId'>,
  locale: string
) {
  const docLang = resolveDocumentLanguage(design?.documentLanguage, locale);
  const base = getDocumentPdfLabels(docLang);
  const tagsLabel = getIndustryCopy(design?.industry, docLang).projectTagsLabel;
  return {
    docLang,
    templateName: getTemplateById(templateId).name,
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
    technologies: `${tagsLabel}${FULL_WIDTH_COLON.has(docLang) ? '：' : ':'}`,
    confidentialResume: base.confidentialResume,
    curriculumVitae: base.curriculumVitae,
    pagePattern: base.pagePattern,
    candidateFallback: base.candidateFallback,
    fluency: base.fluency,
  } satisfies ResumePdfLabels;
}
