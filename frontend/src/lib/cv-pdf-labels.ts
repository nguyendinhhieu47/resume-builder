/**
 * @file cv-pdf-labels.ts
 * @description The words the PDF engine writes into a CV by itself: headings, "Present", the page
 * number. The preview, the downloads and the documents page take them from here, so all show the same.
 */

import type { CvDetail, DesignConfig } from '@/contracts/cv.contract';
import { resolveDocumentLanguage, SUPPORTED_LOCALES } from '../i18n/locales.ts';
import { getDocumentPdfLabels } from './pdf-engine/pdf-labels.ts';
import type { ResumePdfLabels } from './pdf-engine/pdf-theme.ts';
import { getIndustryCopy, INDUSTRY_PRESET_IDS, resolveSectionHeading } from './resume-presets.ts';

const FULL_WIDTH_COLON = new Set<string>(['zh-CN', 'zh-TW', 'ja']);

/** `locale` is the reader's language, for a CV that has none of its own. */
export function cvPdfLabels({ designConfig: design }: Pick<CvDetail, 'designConfig'>, locale: string) {
  const docLang = resolveDocumentLanguage(design?.documentLanguage, locale);
  const base = getDocumentPdfLabels(docLang);
  const tagsLabel = getIndustryCopy(design?.industry, docLang).projectTagsLabel;
  return {
    docLang,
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
    skillLevels: base.skillLevels,
  } satisfies ResumePdfLabels;
}

/** The words of every language and trade, or of no trade, for the import, which has to know what EzCV writes. */
export const allCvPdfLabels = () =>
  SUPPORTED_LOCALES.flatMap((documentLanguage) =>
    [undefined, ...INDUSTRY_PRESET_IDS].map((industry) =>
      cvPdfLabels({ designConfig: { documentLanguage, industry } as DesignConfig }, documentLanguage)
    )
  );
