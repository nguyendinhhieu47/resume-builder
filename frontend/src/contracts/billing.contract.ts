/**
 * @file billing.contract.ts
 * @description Prepaid credits for EzCV AI: what a person has left and how it was used.
 */

import { z } from 'zod';

/** `GET /billing/credits`: whether a request could start now, and on which credit. */
export const CreditsOverviewSchema = z.object({
  /** Whether this server has EzCV AI at all. `reason` may name something else first. */
  configured: z.boolean(),
  available: z.boolean(),
  /** The error code a request would get now. */
  reason: z.string().nullable(),
  free: z.number().int(),
  paid: z.number().int(),
  /** The credit that the next request takes; null when there is none, or when it takes none. */
  next: z.enum(['free', 'paid']).nullable(),
  /** Free credits are left but stopped for the month. */
  trialExhausted: z.boolean(),
  resumesAt: z.string().nullable(),
  /** A self-hosted copy without credits. */
  unlimited: z.boolean(),
});

/** What `GET /billing/packs` tells everybody, also visitors without a session. */
export const EzcvOfferSchema = z.object({
  configured: z.boolean(),
  unlimited: z.boolean(),
});

export const CreditHistoryItemSchema = z.object({
  id: z.string(),
  /** `hold` is a credit in use or spent; `return` one that came back. */
  reason: z.string(),
  kind: z.enum(['free', 'paid']),
  delta: z.number().int(),
  createdAt: z.string(),
  pack: z.string().nullable(),
  feature: z.string().nullable(),
});

/** `GET /billing/history`, newest first. */
export const CreditHistorySchema = z.object({
  items: z.array(CreditHistoryItemSchema),
  nextCursor: z.string().nullable(),
});

export type CreditsOverview = z.infer<typeof CreditsOverviewSchema>;
export type EzcvOffer = z.infer<typeof EzcvOfferSchema>;
export type CreditHistoryItem = z.infer<typeof CreditHistoryItemSchema>;
export type CreditHistory = z.infer<typeof CreditHistorySchema>;
