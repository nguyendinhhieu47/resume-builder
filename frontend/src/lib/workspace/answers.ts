/**
 * What the server's answers about documents and applications must have before they are stored in
 * this browser or shown. Only what the app cannot do without: a document is never refused for
 * what somebody typed into it, and fields that are not known here are kept.
 */

import { z } from 'zod';

import type { JobApplication } from '@/contracts/job-tracker.contract';
import type { StoredDocumentRecord, StoredDocumentSummary } from './types.ts';

const summary = z.looseObject({
  id: z.string().min(1),
  docType: z.enum(['resume', 'cover_letter']),
  title: z.string(),
  updatedAt: z.string().min(1),
});
const document = summary.extend({ content: z.looseObject({}) });
const application = z.looseObject({ id: z.string().min(1), status: z.string(), updatedAt: z.string().min(1) });

const listOf = <T>(item: z.ZodType<T>) => z.looseObject({ items: z.array(item) }) as unknown as z.ZodType<{ items: T[] }>;

export const DocumentAnswer = document as unknown as z.ZodType<StoredDocumentRecord>;
export const DocumentListAnswer = listOf(DocumentAnswer);
export const DocumentSummaryListAnswer = listOf(summary as unknown as z.ZodType<StoredDocumentSummary>);
export const ApplicationAnswer = application as unknown as z.ZodType<JobApplication>;
export const ApplicationListAnswer = listOf(ApplicationAnswer);
