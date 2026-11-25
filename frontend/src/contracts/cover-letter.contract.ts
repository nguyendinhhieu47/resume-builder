/**
 * @file cover-letter.contract.ts
 * @description Cover Letter domain contracts (Zod schemas & TypeScript types).
 */

import { z } from 'zod';
import { DesignConfigSchema } from './cv.contract';

export const CoverLetterContentSchema = z.object({
  sender: z.object({
    fullName: z.string(),
    title: z.string().default(''),
    email: z.string().default(''),
    phone: z.string().default(''),
    location: z.string().default(''),
    website: z.string().default(''),
  }),
  recipient: z.object({
    name: z.string().default('Hiring Manager'),
    title: z.string().default(''),
    company: z.string().default(''),
    address: z.string().default(''),
  }),
  date: z.string().default(''),
  subject: z.string().default(''),
  greeting: z.string().default('Dear Hiring Manager,'),
  paragraphs: z.array(z.string()).default([]),
  signOff: z.string().default('Sincerely,'),
});

export const CoverLetterDetailSchema = z.object({
  id: z.string(),
  docType: z.literal('cover_letter').default('cover_letter'),
  linkedResumeId: z.string().nullable().optional(),
  title: z.string(),
  slug: z.string(),
  templateId: z.string().default('harvard-ats-clean'),
  designConfig: DesignConfigSchema.optional(),
  content: CoverLetterContentSchema,
  isPublic: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type CoverLetterContent = z.infer<typeof CoverLetterContentSchema>;
export type CoverLetterDetail = z.infer<typeof CoverLetterDetailSchema>;
