import type { CvContent, DesignConfig, IndustryPresetId } from '@/contracts/cv.contract';
import { resolveDocumentLanguage, type DocumentLanguage } from '../../i18n/locales.ts';
import { createBlankCv, createStarterCvForIndustry } from '../resume-presets.ts';

/** `blank` starts from empty fields; `sample` pre-fills industry example content to edit. */
export type NewResumeStartMode = 'blank' | 'sample';

export interface NewResumeChoice {
  mode: NewResumeStartMode;
  /** Used by `sample` only. */
  industry: IndustryPresetId;
  docLang: DocumentLanguage;
  /** Without one, the template of the industry. */
  templateId?: string;
}

export interface NewResumeContext {
  uiLocale: string;
  /** The title of a blank résumé, without its number. */
  blankTitle: string;
  /** How many résumés there are already; the new title gets the next number. */
  resumeCount: number;
}

export interface NewResumeDraft {
  docType: 'resume';
  title: string;
  templateId: string;
  designConfig: DesignConfig;
  content: CvContent;
}

/** The document a choice stands for, not stored yet. */
export function resumeDraftFromChoice(
  { mode, industry, docLang, templateId }: NewResumeChoice,
  { uiLocale, blankTitle, resumeCount }: NewResumeContext,
): NewResumeDraft {
  const language = resolveDocumentLanguage(docLang, uiLocale);
  const template = templateId || undefined;
  const start =
    mode === 'blank'
      ? { ...createBlankCv(language, template), title: blankTitle }
      : createStarterCvForIndustry(industry, language, template);
  return {
    docType: 'resume',
    title: `${start.title} (${resumeCount + 1})`,
    templateId: start.templateId,
    designConfig: start.designConfig,
    content: start.content,
  };
}
