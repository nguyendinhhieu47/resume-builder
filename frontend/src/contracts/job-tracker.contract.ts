/**
 * @file job-tracker.contract.ts
 * @description Job Application Tracker domain contracts (Kanban, List, CSV export/import).
 */

import { z } from 'zod';

export const JobStatusSchema = z.enum([
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
]);

export const JobContactSchema = z.object({
  name: z.string(),
  role: z.string().optional(),
  email: z.string().optional(),
});

export const JobApplicationSchema = z.object({
  id: z.string(),
  resumeId: z.string().nullable().optional(),
  coverLetterId: z.string().nullable().optional(),
  company: z.string().min(1, 'Company is required'),
  position: z.string().min(1, 'Position is required'),
  status: JobStatusSchema.default('saved'),
  jobUrl: z.string().nullable().optional(),
  jobDescription: z.string().nullable().optional(),
  salaryRange: z.string().nullable().optional(),
  contacts: z.array(JobContactSchema).default([]),
  notes: z.string().nullable().optional(),
  appliedAt: z.string().nullable().optional(),
  followUpAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type JobStatus = z.infer<typeof JobStatusSchema>;
export type JobContact = z.infer<typeof JobContactSchema>;
export type JobApplication = z.infer<typeof JobApplicationSchema>;
