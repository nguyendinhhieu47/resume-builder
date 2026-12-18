import { z } from 'zod';

export const AgentTokenSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['pat', 'pair']),
  name: z.string(),
  tokenPrefix: z.string(),
  scopes: z.array(z.string()),
  documentId: z.string().uuid().nullable().optional(),
  clientName: z.string().nullable().optional(),
  lastUsedAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  hardExpiresAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const IssuedAgentTokenSchema = z.object({
  token: AgentTokenSchema,
  rawToken: z.string(),
});

export const AgentTokenListSchema = z.object({
  items: z.array(AgentTokenSchema),
});

export const AgentAuditLogSchema = z.object({
  id: z.string().uuid(),
  tokenId: z.string().uuid().nullable().optional(),
  clientName: z.string().nullable().optional(),
  toolName: z.string(),
  targetId: z.string().uuid().nullable().optional(),
  versionId: z.string().uuid().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
});

export const AgentAuditListSchema = z.object({
  items: z.array(AgentAuditLogSchema),
});

export const AgentActivityBaselineSchema = z.object({
  items: z.array(AgentAuditLogSchema),
  cursor: z.string(),
});

export const AgentActivityPageSchema = z.object({
  items: z.array(AgentAuditLogSchema),
  nextSince: z.string(),
});

export const AgentEventSchema = z.object({
  type: z.string(),
  documentId: z.string().optional(),
  versionId: z.string().optional(),
  source: z.string().optional(),
  clientName: z.string().optional(),
  toolName: z.string().optional(),
  updatedAt: z.string().optional(),
  timestamp: z.string(),
});

export type AgentToken = z.infer<typeof AgentTokenSchema>;
export type IssuedAgentToken = z.infer<typeof IssuedAgentTokenSchema>;
export type AgentAuditLog = z.infer<typeof AgentAuditLogSchema>;
export type AgentEventPayload = z.infer<typeof AgentEventSchema>;
