/**
 * @file ats-report.contract.ts
 * @description ATS (Applicant Tracking System) analysis contracts.
 *
 * This file defines the data structures for ATS compatibility analysis,
 * including scoring results, keyword analysis, and improvement suggestions.
 *
 * The ATS analyzer evaluates CVs against job descriptions to determine
 * how well they will perform when processed by automated screening systems.
 *
 * @see src/features/ats-analyzer/ for ATS analysis UI components
 * @see src/lib/sse-client.ts for real-time analysis progress streaming
 */

import { z } from 'zod';

/* =========================================================================
 * ANALYSIS RESULT SCHEMAS
 * ========================================================================= */

/**
 * Schema for a single keyword match result.
 */
export const KeywordMatchSchema = z.object({
  keyword: z.string(),
  found: z.boolean(),
  frequency: z.number().int().min(0),
  importance: z.enum(['critical', 'high', 'medium', 'low']),
});

/**
 * Schema for an improvement suggestion.
 */
export const SuggestionSchema = z.object({
  id: z.string().uuid(),
  section: z.string(),
  severity: z.enum(['critical', 'warning', 'info']),
  message: z.string(),
  suggestion: z.string(),
});

/**
 * Schema for the complete ATS analysis report.
 */
export const AtsReportSchema = z.object({
  id: z.string().uuid(),
  cvId: z.string().uuid(),
  overallScore: z.number().min(0).max(100),
  categoryScores: z.object({
    keywords: z.number().min(0).max(100),
    formatting: z.number().min(0).max(100),
    structure: z.number().min(0).max(100),
    readability: z.number().min(0).max(100),
  }),
  keywordMatches: z.array(KeywordMatchSchema),
  suggestions: z.array(SuggestionSchema),
  analyzedAt: z.string().datetime(),
});

/* =========================================================================
 * SSE PROGRESS SCHEMAS – Real-time analysis progress events
 * ========================================================================= */

/**
 * Schema for SSE progress events during ATS analysis.
 * Emitted by the backend as the analysis pipeline processes each stage.
 */
export const AtsProgressEventSchema = z.object({
  stage: z.enum([
    'parsing',
    'keyword-extraction',
    'scoring',
    'generating-suggestions',
    'complete',
  ]),
  percentage: z.number().min(0).max(100),
  message: z.string(),
});

/* =========================================================================
 * INFERRED TYPES
 * ========================================================================= */

/** Single keyword match result type. */
export type KeywordMatch = z.infer<typeof KeywordMatchSchema>;

/** Single improvement suggestion type. */
export type Suggestion = z.infer<typeof SuggestionSchema>;

/** Complete ATS analysis report type. */
export type AtsReport = z.infer<typeof AtsReportSchema>;

/** SSE progress event type for real-time analysis updates. */
export type AtsProgressEvent = z.infer<typeof AtsProgressEventSchema>;
