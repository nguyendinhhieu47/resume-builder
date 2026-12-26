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
  /** The free credits come on another day: enough accounts got theirs from this network today. */
  trialPending: z.boolean().default(false),
  /** This mailbox had its free credits with another account, so there are none for this one. */
  trialUsedBefore: z.boolean().default(false),
});

/** What `GET /billing/packs` tells about EzCV AI, also to visitors without a session. */
export const EzcvOfferSchema = z.object({
  configured: z.boolean(),
  unlimited: z.boolean(),
});

/** A number of credits for a price. The names of the packs are in the messages, by id. */
export const PackSchema = z.object({
  id: z.string(),
  priceVnd: z.number().int(),
  credits: z.number().int(),
});

/** An account for people who want to support the site. */
export const DonationSchema = z.object({
  bank: z.string(),
  account: z.string(),
  holder: z.string(),
  /** A picture that fills in the transfer, without an amount. */
  qrUrl: z.string(),
});

/** All of `GET /billing/packs`. */
export const ShopSchema = EzcvOfferSchema.extend({
  /** Whether an order can be made now. */
  selling: z.boolean(),
  /** When selling goes on by itself; null when it does not, or nobody knows. */
  resumesAt: z.string().nullable(),
  supportEmail: z.string().nullable(),
  packs: z.array(PackSchema),
  /** Null when the owner has not set one. A server from before this field leaves it out. */
  donation: DonationSchema.nullish().transform((donation) => donation ?? null),
});

/** `POST /billing/orders` and `GET /billing/orders/{id}`: one purchase, as its buyer sees it. */
export const OrderSchema = z.object({
  id: z.string(),
  /** What the transfer has to say. */
  code: z.string(),
  pack: z.string(),
  priceVnd: z.number().int(),
  credits: z.number().int(),
  /** `short`: money came, but no transfer paid for the pack. */
  state: z.enum(['waiting', 'paid', 'short', 'expired']),
  /** All transfers for the order together. */
  receivedVnd: z.number().int(),
  missingVnd: z.number().int(),
  /** When the page stops waiting. Money that comes later still counts. */
  expiresAt: z.string(),
  /** What this buyer got; twice the pack when it was paid twice. */
  creditsGranted: z.number().int(),
  /** Paid back; not part of `receivedVnd`. */
  refundedVnd: z.number().int(),
  /** The part of `creditsGranted` that the money paid back had bought. */
  creditsRefunded: z.number().int(),
  bank: z
    .object({ name: z.string(), account: z.string(), holder: z.string(), qrUrl: z.string() })
    .nullable(),
  supportEmail: z.string().nullable(),
});

export const CreditHistoryItemSchema = z.object({
  id: z.string(),
  /** `hold` is a credit in use or spent; `return` one that came back. */
  reason: z.string(),
  kind: z.enum(['free', 'paid']),
  delta: z.number().int(),
  createdAt: z.string(),
  pack: z.string().nullable(),
  /** Of the person's own order. */
  orderCode: z.string().nullable(),
  feature: z.string().nullable(),
});

/** `GET /billing/history`, newest first. */
export const CreditHistorySchema = z.object({
  items: z.array(CreditHistoryItemSchema),
  nextCursor: z.string().nullable(),
});

export type CreditsOverview = z.infer<typeof CreditsOverviewSchema>;
export type EzcvOffer = z.infer<typeof EzcvOfferSchema>;
export type Pack = z.infer<typeof PackSchema>;
export type Donation = z.infer<typeof DonationSchema>;
export type Shop = z.infer<typeof ShopSchema>;
export type Order = z.infer<typeof OrderSchema>;
export type CreditHistoryItem = z.infer<typeof CreditHistoryItemSchema>;
export type CreditHistory = z.infer<typeof CreditHistorySchema>;
