/**
 * @file credit-check.ts
 * @description What became of the credit of an answer that ended without saying so: after Stop or
 * a lost connection. Read from the history, where the server writes it down; never guessed.
 */

import type { CreditHistoryItem } from '../../../contracts/billing.contract.ts';

/** The server settles a moment after the browser has gone. */
const WAITS_MS = [400, 1200, 3000, 6000];

/** Around the server's time in the answer's `Date` header, which has whole seconds only. */
const BEFORE_MS = 5000;
const AFTER_MS = 1500;

interface CreditCheck {
  feature: 'chat' | 'assist' | 'review';
  /**
   * When the answer began, by the server's clock; null when that is not known. A function where only
   * the answer with the history tells.
   */
  openedAt: Date | null | (() => Date | null);
  /** How long the credit may have been taken after that: without an answer, up to the end of the request. */
  lastsMs?: number;
  /** Whether text or a proposal had reached the person, which is what a credit is spent on. */
  hasContent: boolean;
  fetchHistory: () => Promise<CreditHistoryItem[]>;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function checkCredit({
  feature,
  openedAt,
  lastsMs = 0,
  hasContent,
  fetchHistory,
  sleep = wait,
}: CreditCheck): Promise<'spent' | 'returned' | 'unknown'> {
  if (!openedAt) return 'unknown';
  const isOurs = (item: CreditHistoryItem) => {
    const start = typeof openedAt === 'function' ? openedAt() : openedAt;
    if (!start || item.feature !== feature || !['hold', 'return'].includes(item.reason)) return false;
    const after = Date.parse(item.createdAt) - start.getTime();
    return after >= -BEFORE_MS && after <= lastsMs + AFTER_MS;
  };
  for (const ms of WAITS_MS) {
    await sleep(ms);
    const reasons = new Set((await fetchHistory().catch(() => [])).filter(isOurs).map(({ reason }) => reason));
    // Two of them are two tabs at the same moment.
    if (reasons.size !== 1) continue;
    if (reasons.has('return')) return 'returned';
    if (hasContent) return 'spent';
  }
  return 'unknown';
}
