import type { CvContent, DesignConfig, IndustryPresetId, ResumeSectionOrderKey } from '../../contracts/cv.contract.ts';
import { PHOTO_TEMPLATE_SPECS, type PhotoTemplateId } from '../pdf-engine/template-specs-photo.ts';
import type { SampleProfile, SampleRoleId } from './types.ts';
import { SALES_SAMPLE } from './sales.ts';
import { MARKETING_CONTENT_SAMPLE } from './marketing-content.ts';
import { ACCOUNTING_SAMPLE } from './accounting.ts';
import { HR_SAMPLE } from './hr.ts';
import { IT_HELPDESK_SAMPLE } from './it-helpdesk.ts';
import { CUSTOMER_SERVICE_SAMPLE } from './customer-service.ts';
import { DESIGN_SAMPLE } from './design.ts';
import { FRESH_GRADUATE_SAMPLE } from './fresh-graduate.ts';

export type { SampleRoleId } from './types.ts';

export const SAMPLE_ROLES: readonly SampleRoleId[] = [
  'sales',
  'marketing-content',
  'accounting',
  'hr',
  'it-helpdesk',
  'customer-service',
  'design',
  'fresh-graduate',
];

const PROFILES: Record<SampleRoleId, SampleProfile> = {
  sales: SALES_SAMPLE,
  'marketing-content': MARKETING_CONTENT_SAMPLE,
  accounting: ACCOUNTING_SAMPLE,
  hr: HR_SAMPLE,
  'it-helpdesk': IT_HELPDESK_SAMPLE,
  'customer-service': CUSTOMER_SERVICE_SAMPLE,
  design: DESIGN_SAMPLE,
  'fresh-graduate': FRESH_GRADUATE_SAMPLE,
};

/** Template preselected when a CV is started from a role sample. */
export const ROLE_TEMPLATE: Record<SampleRoleId, PhotoTemplateId> = {
  sales: 'photo-teal',
  'marketing-content': 'photo-sage',
  accounting: 'photo-single',
  hr: 'photo-blush',
  'it-helpdesk': 'photo-navy',
  'customer-service': 'photo-sunrise',
  design: 'photo-lavender',
  'fresh-graduate': 'photo-graduate',
};

/** Sample role used to render each template's preview image. */
export const TEMPLATE_PREVIEW_ROLE: Record<PhotoTemplateId, SampleRoleId> = {
  'photo-sage': 'marketing-content',
  'photo-navy': 'it-helpdesk',
  'photo-teal': 'sales',
  'photo-elegant': 'customer-service',
  'photo-band': 'it-helpdesk',
  'photo-single': 'accounting',
  'photo-blush': 'hr',
  'photo-sunrise': 'sales',
  'photo-burgundy': 'accounting',
  'photo-timeline': 'hr',
  'photo-graduate': 'fresh-graduate',
  'photo-lavender': 'design',
  'photo-minimal': 'it-helpdesk',
  'photo-twotone': 'marketing-content',
};

const ROLE_INDUSTRY: Record<SampleRoleId, IndustryPresetId> = {
  sales: 'business',
  'marketing-content': 'creative',
  accounting: 'business',
  hr: 'business',
  'it-helpdesk': 'tech',
  'customer-service': 'business',
  design: 'creative',
  'fresh-graduate': 'general',
};

const FRESH_GRADUATE_ORDER: ResumeSectionOrderKey[] = [
  'summary', 'education', 'volunteer', 'experience', 'awards', 'skills',
  'languages', 'certifications', 'projects', 'interests', 'references',
];

/** Public URL of the illustrated portrait for a role. */
export function sampleAvatarUrl(role: SampleRoleId): string {
  return `/samples/avatars/${role}.png`;
}

const uuid = (): string => globalThis.crypto.randomUUID();

function toContent(p: SampleProfile): CvContent {
  const dated = { isCurrentRole: false, hidden: false };
  return {
    personalInfo: { ...p.personal, website: '', summary: '', avatar: '' },
    profiles: [],
    experience: p.experience.map((e) => ({ ...dated, ...e, id: uuid(), isCurrentRole: e.endDate === null })),
    education: p.education.map((e) => ({ hidden: false, ...e, id: uuid() })),
    skills: p.skills.map((s) => ({ ...s, id: uuid(), category: 'General', keywords: [], hidden: false })),
    projects: [],
    languages: (p.languages ?? []).map((l) => ({ ...l, id: uuid(), hidden: false })),
    certifications: (p.certifications ?? []).map((c) => ({ ...c, id: uuid(), hidden: false })),
    awards: (p.awards ?? []).map((a) => ({ ...a, id: uuid(), hidden: false })),
    interests: (p.interests ?? []).map((name) => ({ name, id: uuid(), keywords: [], hidden: false })),
    volunteer: (p.volunteer ?? []).map((v) => ({ ...dated, ...v, id: uuid() })),
    references: [],
  };
}

/**
 * The CV of the folk-tale figure who stands for a role on the template pictures, in Vietnamese;
 * the portrait is added separately (`avatar: ''`).
 */
export function createRoleSampleCv(role: SampleRoleId): {
  title: string;
  templateId: PhotoTemplateId;
  designConfig: DesignConfig;
  content: CvContent;
} {
  const profile = PROFILES[role];
  const templateId = ROLE_TEMPLATE[role];
  const spec = PHOTO_TEMPLATE_SPECS[templateId];
  const designConfig: DesignConfig = {
    paperSize: 'a4',
    // The template's own defaults; the PDF reads line height from the template spec.
    fontSize: spec.defaultBaseFontSize,
    lineHeight: 0.62,
    marginMm: spec.defaultMarginMm,
    industry: ROLE_INDUSTRY[role],
    documentLanguage: 'vi',
    ...(role === 'fresh-graduate' ? { sectionOrder: [...FRESH_GRADUATE_ORDER] } : {}),
  };
  return { title: profile.title, templateId, designConfig, content: toContent(profile) };
}
