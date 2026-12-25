/**
 * @file ai.contract.ts
 * @description AI Assistant, Chat Tool-Calling, Diff Proposals, and Hybrid Review domain contracts.
 */

import { z } from 'zod';

export const AiProviderSchema = z.enum(['ezcv', 'builtin', 'openai', 'gemini', 'ollama']);

export const AiActionTypeSchema = z.enum([
  'improve_bullet',
  'tailor_summary',
  'draft_cover_letter',
]);

export const AiAssistRequestSchema = z.object({
  action: AiActionTypeSchema,
  text: z.string(),
  jobDescription: z.string().default(''),
  roleTitle: z.string().default(''),
  company: z.string().default(''),
  candidateName: z.string().default(''),
  provider: AiProviderSchema.default('builtin'),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  baseUrl: z.string().optional(),
});

/** What became of the credit that a request to EzCV AI took. */
export const AiCreditSchema = z.enum(['spent', 'returned']);

export const AiAssistResponseSchema = z.object({
  result: z.string(),
  variants: z.array(z.string()).optional(),
  provider: z.string(),
  credit: AiCreditSchema.optional(),
  notices: z.array(z.string()).optional(),
});

export const AiChatAttachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number(),
  content: z.string().optional(),
});

export const AiFocusContextSchema = z.object({
  section: z.string(),
  itemId: z.string().optional(),
  fieldPath: z.string().optional(),
  label: z.string().optional(),
  text: z.string(),
});

export const AiPageMetricsSchema = z.object({
  pageCount: z.number().int().min(1),
  targetPages: z.number().int().min(1).optional(),
});

export const AiProposedChangeKindSchema = z.enum([
  'patch_content',
  'update_design',
  'create_cover_letter',
  'create_application',
]);

export const AiProposedChangeStatusSchema = z.enum(['pending', 'applied', 'rejected']);

export const AiProposedChangeSchema = z.object({
  id: z.string(),
  kind: AiProposedChangeKindSchema,
  toolName: z.string(),
  summary: z.string(),
  section: z.string().optional(),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  payload: z.record(z.string(), z.unknown()),
  status: AiProposedChangeStatusSchema.optional(),
  createdResourceId: z.string().optional(),
});

export const AiChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  attachments: z.array(AiChatAttachmentSchema).optional(),
  proposals: z.array(AiProposedChangeSchema).optional(),
  stopped: z.boolean().optional(),
  toolSteps: z.array(z.string()).optional(),
  createdAt: z.string().optional(),
});

export const AiChatEventSchema = z.object({
  type: z.enum(['status', 'tool_start', 'tool_done', 'delta', 'proposal', 'notice', 'credit', 'done', 'error']),
  message: z.string().optional(),
  toolName: z.string().optional(),
  delta: z.string().optional(),
  proposal: AiProposedChangeSchema.optional(),
  provider: z.string().optional(),
  error: z.string().optional(),
  /** Of a `notice` (`ANSWER_CUT`, `INPUT_SHORTENED`) or an `error`. */
  code: z.string().optional(),
  /** Of a `credit`. */
  outcome: AiCreditSchema.optional(),
});

export const AiReviewIssueSchema = z.object({
  id: z.string(),
  severity: z.enum(['critical', 'warning', 'suggestion']),
  category: z.string(),
  section: z.string().optional(),
  title: z.string(),
  message: z.string(),
  fixPrompt: z.string(),
});

export const AiReviewAtsSchema = z.object({
  score: z.number(),
  totalBullets: z.number(),
  metricBullets: z.number(),
  matchedKeywords: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export const AiReviewResponseSchema = z.object({
  mode: z.enum(['hybrid', 'ats_only']),
  provider: z.string(),
  atsScore: z.number(),
  aiScore: z.number().nullable().optional(),
  combinedScore: z.number(),
  summary: z.string(),
  strengths: z.array(z.string()),
  issues: z.array(AiReviewIssueSchema),
  ats: AiReviewAtsSchema,
  credit: AiCreditSchema.optional(),
  notices: z.array(z.string()).optional(),
});

export type AiCredit = z.infer<typeof AiCreditSchema>;
export type AiProvider = z.infer<typeof AiProviderSchema>;
export type AiActionType = z.infer<typeof AiActionTypeSchema>;
export type AiAssistRequest = z.infer<typeof AiAssistRequestSchema>;
export type AiAssistResponse = z.infer<typeof AiAssistResponseSchema>;
export type AiChatAttachment = z.infer<typeof AiChatAttachmentSchema>;
export type AiFocusContext = z.infer<typeof AiFocusContextSchema>;
export type AiPageMetrics = z.infer<typeof AiPageMetricsSchema>;
export type AiProposedChangeKind = z.infer<typeof AiProposedChangeKindSchema>;
export type AiProposedChangeStatus = z.infer<typeof AiProposedChangeStatusSchema>;
export type AiProposedChange = z.infer<typeof AiProposedChangeSchema>;
export type AiChatMessage = z.infer<typeof AiChatMessageSchema>;
export type AiChatEvent = z.infer<typeof AiChatEventSchema>;
export type AiReviewIssue = z.infer<typeof AiReviewIssueSchema>;
export type AiReviewResponse = z.infer<typeof AiReviewResponseSchema>;
