/**
 * @file ai.contract.ts
 * @description AI Assistant & Bullet Tailor domain contracts.
 */

import { z } from 'zod';

export const AiProviderSchema = z.enum(['builtin', 'openai', 'gemini', 'ollama']);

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

export const AiAssistResponseSchema = z.object({
  result: z.string(),
  variants: z.array(z.string()).optional(),
  provider: z.string(),
});

export type AiProvider = z.infer<typeof AiProviderSchema>;
export type AiActionType = z.infer<typeof AiActionTypeSchema>;
export type AiAssistRequest = z.infer<typeof AiAssistRequestSchema>;
export type AiAssistResponse = z.infer<typeof AiAssistResponseSchema>;
