/**
 * @file cv.contract.ts
 * @description CV domain contracts (Zod schemas & TypeScript types).
 *
 * This file is the Single Source of Truth for all CV-related data structures
 * exchanged between the frontend and backend, incorporating Unified Schema features
 * inspired by Reactive Resume (item visibility flags, keywords, custom fields).
 *
 * @see src/features/cv-workbench/ for CV editing and rendering components
 * @see src/lib/api-client.ts for runtime schema validation
 */

import { z } from 'zod';

/* =========================================================================
 * SECTION SCHEMAS – Individual CV sections for modular composition
 * ========================================================================= */

/**
 * Schema for a single work experience entry.
 */
export const ExperienceEntrySchema = z.object({
  id: z.string().uuid(),
  company: z.string(),
  position: z.string(),
  location: z.string().optional(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  isCurrentRole: z.boolean().default(false),
  highlights: z.array(z.string()),
  /** Visibility flag to show/hide this item for specific job applications */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a single education entry.
 */
export const EducationEntrySchema = z.object({
  id: z.string().uuid(),
  institution: z.string(),
  degree: z.string(),
  field: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  gpa: z.string().optional(),
  highlights: z.array(z.string()),
  /** Visibility flag to show/hide this item for specific job applications */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a technical or professional skill group.
 */
export const SkillSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string(),
  category: z.string().default('General'),
  proficiency: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).optional(),
  level: z.number().min(0).max(5).optional(),
  keywords: z.array(z.string()).default([]),
  /** Visibility flag to show/hide this item for specific job applications */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a single project entry.
 */
export const ProjectEntrySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
  /** The main link: the running product, the article, or the code when there is nothing else. */
  url: z.string().optional(),
  /** A second link, usually the source code. */
  sourceUrl: z.string().optional(),
  technologies: z.array(z.string()),
  highlights: z.array(z.string()),
  /** Visibility flag to show/hide this item for specific job applications */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a certification or award entry.
 */
export const CertificationEntrySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  issuer: z.string(),
  date: z.string(),
  url: z.string().optional(),
  description: z.string().optional(),
  /** Visibility flag to show/hide this item for specific job applications */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a social/web profile entry (LinkedIn, GitHub, Twitter, Portfolio, etc.).
 */
export const ProfileEntrySchema = z.object({
  id: z.string().uuid(),
  network: z.string(),
  username: z.string().optional(),
  url: z.string(),
  icon: z.string().optional(),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

/**
 * Schema for an award or honor entry.
 */
export const AwardEntrySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  awarder: z.string(),
  date: z.string(),
  url: z.string().optional(),
  description: z.string().optional(),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

/**
 * Schema for an extracurricular interest / hobby entry.
 */
export const InterestEntrySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  keywords: z.array(z.string()).default([]),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a volunteer leadership or community service entry.
 */
export const VolunteerEntrySchema = z.object({
  id: z.string().uuid(),
  organization: z.string(),
  position: z.string(),
  location: z.string().optional(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  isCurrentRole: z.boolean().default(false),
  url: z.string().optional(),
  highlights: z.array(z.string()).default([]),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a professional reference entry.
 */
export const ReferenceEntrySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  position: z.string(),
  company: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  description: z.string().optional(),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

/**
 * Schema for a spoken/written language entry (IELTS, JLPT, CEFR, native fluency, etc.).
 */
export const LanguageEntrySchema = z.object({
  id: z.string().uuid(),
  language: z.string(),
  fluency: z
    .enum(['native', 'fluent', 'professional', 'intermediate', 'elementary'])
    .default('professional'),
  certification: z.string().optional(),
  /** Visibility flag to show/hide this item */
  hidden: z.boolean().default(false),
});

export const IndustryPresetIdSchema = z.enum([
  'general',
  'tech',
  'business',
  'creative',
  'academic',
]);

export const ResumeSectionOrderKeySchema = z.enum([
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'languages',
  'certifications',
  'awards',
  'volunteer',
  'interests',
  'references',
]);

/* =========================================================================
 * COMPOSITE CV SCHEMAS
 * ========================================================================= */

export const GenderSchema = z.enum(['male', 'female', 'other']);
export type Gender = z.infer<typeof GenderSchema>;

/**
 * Schema for the complete CV content structure.
 * Combines all section schemas into a unified document model.
 */
export const CvContentSchema = z.object({
  personalInfo: z.object({
    fullName: z.string(),
    title: z.string(),
    email: z.union([z.string().email(), z.literal('')]),
    phone: z.string().optional(),
    location: z.string().optional(),
    website: z.string().optional(),
    /** @deprecated Legacy field auto-migrated into `profiles[]` */
    linkedin: z.string().optional(),
    /** @deprecated Legacy field auto-migrated into `profiles[]` */
    github: z.string().optional(),
    summary: z.string().optional(),
    objective: z.string().optional(),
    avatar: z.string().optional(),
    /** Free text, shown as typed (e.g. "18/12/1997"). */
    dateOfBirth: z.string().optional(),
    gender: GenderSchema.optional(),
  }),
  profiles: z.array(ProfileEntrySchema).optional().default([]),
  experience: z.array(ExperienceEntrySchema),
  education: z.array(EducationEntrySchema),
  skills: z.array(SkillSchema),
  projects: z.array(ProjectEntrySchema),
  languages: z.array(LanguageEntrySchema).optional(),
  certifications: z.array(CertificationEntrySchema).optional().default([]),
  awards: z.array(AwardEntrySchema).optional().default([]),
  interests: z.array(InterestEntrySchema).optional().default([]),
  volunteer: z.array(VolunteerEntrySchema).optional().default([]),
  references: z.array(ReferenceEntrySchema).optional().default([]),
});

/**
 * Schema for CV metadata (used in list views).
 */
export const CvMetadataSchema = z.object({
  id: z.string().uuid(),
  docType: z.enum(['resume', 'cover_letter']).optional(),
  ownerUsername: z.string().optional(),
  linkedResumeId: z.string().uuid().nullable().optional(),
  title: z.string(),
  slug: z.string(),
  templateId: z.string(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  atsScore: z.number().min(0).max(100).nullable().default(0),
  isPublic: z.boolean().optional(),
  hasSharePassword: z.boolean().optional(),
  viewCount: z.number().optional(),
  downloadCount: z.number().optional(),
  deletedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SkillDisplayStyleSchema = z.enum([
  'inline',
  'pills',
  'compact-grid',
  'bars',
  'dots',
  'stars',
]);

export const DocumentLanguageSchema = z.enum([
  'auto',
  'vi',
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'ko',
]);

export const AvatarShapeSchema = z.enum(['circle', 'rounded', 'square']);

/**
 * Visual & typographic customization config synced between Live Preview and Typst PDF.
 */
export const DesignConfigSchema = z.object({
  paperSize: z.enum(['a4', 'letter']).default('a4'),
  documentLanguage: DocumentLanguageSchema.optional(),
  fontFamily: z.enum(['serif', 'sans', 'mono']).optional(),
  fontSize: z.number().min(8).max(14).default(10.5),
  lineHeight: z.number().min(0.4).max(1.6).default(0.62),
  primaryColor: z.string().optional(),
  marginMm: z.number().min(8).max(30).default(16),
  sidebarPosition: z.enum(['left', 'right']).optional(),
  skillStyle: SkillDisplayStyleSchema.optional(),
  showAvatar: z.boolean().optional(),
  avatarShape: AvatarShapeSchema.optional(),
  industry: IndustryPresetIdSchema.optional(),
  sectionOrder: z.array(ResumeSectionOrderKeySchema).optional(),
  sectionTitles: z.record(z.string(), z.string()).optional(),
  customCss: z.string().optional(),
});

/**
 * Schema for the full CV detail view (metadata + content + optional designConfig).
 */
export const CvDetailSchema = CvMetadataSchema.extend({
  designConfig: DesignConfigSchema.optional(),
  content: CvContentSchema,
});

/**
 * Schema for a saved CV version snapshot.
 */
export const CvVersionSnapshotSchema = z.object({
  id: z.string(),
  label: z.string(),
  templateId: z.string(),
  designConfig: DesignConfigSchema.optional(),
  content: CvContentSchema,
  createdAt: z.string(),
});

/**
 * Schema for the CV list API response.
 */
export const CvListResponseSchema = z.object({
  items: z.array(CvMetadataSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});

/* =========================================================================
 * INFERRED TYPES
 * ========================================================================= */

/** Single experience entry type. */
export type ExperienceEntry = z.infer<typeof ExperienceEntrySchema>;

/** Single education entry type. */
export type EducationEntry = z.infer<typeof EducationEntrySchema>;

/** Skill type. */
export type Skill = z.infer<typeof SkillSchema>;

/** Single project entry type. */
export type ProjectEntry = z.infer<typeof ProjectEntrySchema>;

/** Single certification entry type. */
export type CertificationEntry = z.infer<typeof CertificationEntrySchema>;

/** Single profile entry type. */
export type ProfileEntry = z.infer<typeof ProfileEntrySchema>;

/** Single award entry type. */
export type AwardEntry = z.infer<typeof AwardEntrySchema>;

/** Single interest entry type. */
export type InterestEntry = z.infer<typeof InterestEntrySchema>;

/** Single volunteer entry type. */
export type VolunteerEntry = z.infer<typeof VolunteerEntrySchema>;

/** Single reference entry type. */
export type ReferenceEntry = z.infer<typeof ReferenceEntrySchema>;

/** Single language entry type. */
export type LanguageEntry = z.infer<typeof LanguageEntrySchema>;

/** Supported multi-industry preset identifier. */
export type IndustryPresetId = z.infer<typeof IndustryPresetIdSchema>;

/** Reorderable resume section key. */
export type ResumeSectionOrderKey = z.infer<typeof ResumeSectionOrderKeySchema>;

/** Complete CV content type. */
export type CvContent = z.infer<typeof CvContentSchema>;

/** CV metadata type (for list views). */
export type CvMetadata = z.infer<typeof CvMetadataSchema>;

/** Full CV detail type (metadata + content). */
export type CvDetail = z.infer<typeof CvDetailSchema>;

/** Supported skill display style override. */
export type SkillDisplayStyle = z.infer<typeof SkillDisplayStyleSchema>;

/** Document language override for PDF export & section headings. */
export type DocumentLanguage = z.infer<typeof DocumentLanguageSchema>;

/** Profile photo crop shape inside PDF headers. */
export type AvatarShape = z.infer<typeof AvatarShapeSchema>;

/** CV design customization config type. */
export type DesignConfig = z.infer<typeof DesignConfigSchema>;

/** CV version snapshot type. */
export type CvVersionSnapshot = z.infer<typeof CvVersionSnapshotSchema>;

/** CV list API response type. */
export type CvListResponse = z.infer<typeof CvListResponseSchema>;
